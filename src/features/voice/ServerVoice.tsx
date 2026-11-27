import { useEffect, useRef, useState } from 'react';
import { encodeWav, MAX_SECONDS, SAMPLE_RATE } from '../../../supabase/functions/_shared/wav';
import { MAX_TRANSCRIPT_BYTES, voiceCommand, type VoiceCommand } from '../../../supabase/functions/_shared/voiceCommand';
import { supabase, supabasePublishableKey } from '../../lib/supabaseDiary';
import { errors, t, type Language, type VoiceError } from '../../locales/i18n';
import { Mic, PencilLine, Square } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type Status = 'idle' | 'requesting' | 'listening' | 'sending' | 'parsing';
export type VoiceFeedback = 'voiceClarify' | 'voiceUnknown' | 'voiceCancelled' | 'voiceNoUndo' | 'voiceEmployerMissing' | 'voiceEmployerAmbiguous';

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');

async function normalizeAudio(chunks: Blob[], mimeType: string) {
  const recorded = await new Blob(chunks, { type: mimeType }).arrayBuffer();
  const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const decoded = await decoder.decodeAudioData(recorded);
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) =>
    decoded.getChannelData(index),
  );
  return encodeWav(channels);
}

async function callVoiceFunction(
  path: 'transcribe?language=hi' | 'transcribe?language=en' | 'parse-command',
  contentType: string,
  body: ArrayBuffer | string,
  signal: AbortSignal,
): Promise<{ data: unknown } | { error: VoiceError }> {
  try {
    const session = await supabase?.auth.getSession();
    const token = session?.data.session?.access_token;
    if (!token || !supabasePublishableKey) return { error: 'signInRequired' };
    const response = await fetch(projectUrl + '/functions/v1/' + path, {
      method: 'POST',
      headers: { 'Content-Type': contentType, Authorization: 'Bearer ' + token, apikey: supabasePublishableKey },
      body,
      cache: 'no-store',
      signal,
    });
    const result = await response.json().catch(() => null);
    if (response.ok) return { data: result };
    const error = result?.error;
    if (errors.includes(error)) return { error };
    if (response.status === 401) return { error: 'signInRequired' };
    return { error: path === 'parse-command' ? 'parserFailed' : 'upstream' };
  } catch {
    return { error: 'connection' };
  }
}

export function ServerVoice({ connected, language, onCommand, onManual }: {
  connected: boolean;
  language: Language;
  onCommand: (command: VoiceCommand) => VoiceFeedback | null;
  onManual: () => void;
}) {
  const [status, setStatus] = useState<Status>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<VoiceError | null>(null);
  const [feedback, setFeedback] = useState<VoiceFeedback | null>(null);
  const active = useRef<MediaRecorder | null>(null);
  const operation = useRef<AbortController | null>(null);
  const releaseCapture = useRef<(() => void) | null>(null);

  useEffect(() => () => {
    operation.current?.abort();
    releaseCapture.current?.();
  }, []);

  function fail(next: VoiceError) {
    setError(next);
    setStatus('idle');
  }

  async function record() {
    setTranscript('');
    setError(null);
    setFeedback(null);
    if (!projectUrl) return fail('configuration');
    if (!connected) return fail('signInRequired');
    if (!window.isSecureContext) return fail('https');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !window.OfflineAudioContext) {
      return fail('unsupported');
    }

    const controller = new AbortController();
    operation.current = controller;
    setStatus('requesting');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (cause) {
      if (!controller.signal.aborted) fail(cause instanceof DOMException && cause.name === 'NotAllowedError'
        ? 'permission' : 'microphone');
      return;
    }

    const chunks: Blob[] = [];
    let timeout: number | undefined;
    function releaseMicrophone() {
      window.clearTimeout(timeout);
      stream.getTracks().forEach((track) => track.stop());
      active.current = null;
      releaseCapture.current = null;
    }
    if (controller.signal.aborted) {
      releaseMicrophone();
      return;
    }
    releaseCapture.current = releaseMicrophone;
    try {
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      let failed = false;
      recorder.ondataavailable = ({ data }) => {
        if (!controller.signal.aborted && data.size) chunks.push(data);
      };
      recorder.onerror = () => {
        failed = true;
        releaseMicrophone();
        if (!controller.signal.aborted) fail('recording');
      };
      recorder.onstop = async () => {
        releaseMicrophone();
        if (failed || controller.signal.aborted) return;
        setStatus('sending');
        try {
          const audio = await normalizeAudio(chunks, recorder.mimeType);
          chunks.length = 0;
          const result = await callVoiceFunction(`transcribe?language=${language}`, 'audio/wav', audio, controller.signal);
          if (controller.signal.aborted) return;
          if ('error' in result) return fail(result.error);
          const data = result.data as { text?: unknown } | null;
          if (typeof data?.text !== 'string' || !data.text.trim()) return fail('emptyTranscript');
          setTranscript(data.text);
        } catch {
          if (!controller.signal.aborted) fail('recording');
        } finally {
          if (!controller.signal.aborted) setStatus('idle');
        }
      };
      recorder.start();
      active.current = recorder;
      timeout = window.setTimeout(stop, MAX_SECONDS * 1000);
      setStatus('listening');
    } catch {
      releaseMicrophone();
      fail('recording');
    }
  }

  function stop() {
    if (active.current?.state === 'recording') active.current.stop();
  }

  async function prepare() {
    setError(null);
    setFeedback(null);
    if (new TextEncoder().encode(transcript).length > MAX_TRANSCRIPT_BYTES) return fail('transcriptLimit');
    const controller = new AbortController();
    operation.current = controller;
    setStatus('parsing');
    const result = await callVoiceFunction('parse-command', 'text/plain; charset=utf-8', transcript, controller.signal);
    if (controller.signal.aborted) return;
    if ('error' in result) return fail(result.error);
    const command = voiceCommand.safeParse(result.data);
    setStatus('idle');
    setTranscript('');
    setFeedback(command.success ? onCommand(command.data) : 'voiceClarify');
  }

  const listening = status === 'listening';
  return (
    <Card aria-labelledby="voice-heading">
      <CardTitle as="h1" id="voice-heading">{t('voice')}</CardTitle>
      <p className="m-0">{t('instructionsServer')}</p>
      <button type="button" onClick={listening ? stop : record} disabled={status !== 'idle' && !listening}
        aria-pressed={listening}
        className={cn('mx-auto flex size-40 flex-col items-center justify-center gap-2 rounded-full text-lg font-extrabold shadow-lg',
          'focus-visible:outline-none focus-visible:ring-[4px] focus-visible:ring-ring/50 disabled:opacity-50',
          listening ? 'animate-pulse bg-destructive text-white' : 'bg-primary text-primary-foreground')}>
        {listening ? <Square aria-hidden="true" className="size-12" /> : <Mic aria-hidden="true" className="size-14" />}
        {t(listening ? 'stop' : 'record')}
      </button>
      <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-3">
        {status !== 'idle' && <p className="m-0 text-center font-semibold">{t(status)}</p>}
        {transcript && <div className="rounded-lg bg-muted p-4">
          <h2 className="m-0 text-base font-semibold text-muted-foreground">{t('transcript')}</h2>
          <p className="m-0 text-lg" lang={language}>{transcript}</p>
        </div>}
        {error && <Alert variant="destructive">{t(error)}</Alert>}
        {feedback && <Alert>{t(feedback)}</Alert>}
      </div>
      <div className="flex flex-wrap gap-3">
        {transcript && <Button size="lg" disabled={status !== 'idle'} onClick={prepare}>{t('prepareVoice')}</Button>}
        <Button size="lg" variant="outline" onClick={onManual}><PencilLine />{t('manualEntry')}</Button>
      </div>
    </Card>
  );
}
