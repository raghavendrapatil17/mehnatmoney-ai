import { useEffect, useRef, useState } from 'react';
import { count } from '@/lib/usage';
import { Link } from 'react-router';
import { Mic, PencilLine, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createRecognition, speechErrorKey, speechRecognitionAvailable, transcriptOf, type Recognition } from '@/lib/browserSpeech';
import type { Employer } from '@core/demoLedger';
import { todayInKolkata } from '@core/demoLedger';
import type { Language } from '@core/format';
import { understandAll } from '@core/ruleParser';
import { speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { languageNames, t, type VoiceError } from '@/locales/i18n';
import type { VoiceCommand } from '../../../supabase/functions/_shared/voiceCommand';
import type { VoiceFeedback } from './ServerVoice';

const MAX_SECONDS = 30;
/** After this much quiet following some speech, recording stops by itself. */
export const SILENCE_MS = 2500;

/**
 * R4 and R5 without API keys: the browser turns speech into text, the rule parser turns text into a draft.
 * One tap to start; it stops on a pause and prepares the draft by itself. Every outcome is also spoken (R11).
 */
export function BrowserVoice({ language, employers, onCommand, onManual }: {
  language: Language;
  employers: Employer[];
  onCommand: (command: VoiceCommand, all?: VoiceCommand[]) => VoiceFeedback | null;
  onManual: () => void;
}) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<VoiceError | null>(null);
  const [feedback, setFeedback] = useState<VoiceFeedback | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const silence = useRef<number | undefined>(undefined);
  const heard = useRef('');
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!listening) return;
    setSeconds(0);
    const tick = window.setInterval(() => setSeconds((value) => Math.min(value + 1, MAX_SECONDS)), 1000);
    return () => window.clearInterval(tick);
  }, [listening]);

  // Stop listening when the screen closes; nothing is kept.
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    window.clearTimeout(silence.current);
    recognition.current?.abort();
  }, []);

  /** Shows a message and reads it aloud, so a worker who does not read still hears it. */
  function fail(key: VoiceError) {
    setError(key);
    speak(t(key), language);
  }

  function answer(key: VoiceFeedback | null) {
    setFeedback(key);
    if (key) speak(t(key), language);
  }

  function prepare(text: string) {
    setError(null);
    const commands = understandAll(text, { today: todayInKolkata(), employers });
    const reply = onCommand(commands[0], commands.length > 1 ? commands : undefined);
    count(reply ? 'voice_unclear' : 'voice_understood');
    answer(reply);
  }

  function record() {
    window.speechSynthesis?.cancel();
    setTranscript('');
    setError(null);
    setFeedback(null);
    heard.current = '';
    if (!window.isSecureContext) return fail('https');
    const recogniser = speechRecognitionAvailable() ? createRecognition(language) : null;
    if (!recogniser) return fail('unsupported');
    let failed = false;
    recogniser.onresult = (event) => {
      heard.current = transcriptOf(event);
      setTranscript(heard.current);
      window.clearTimeout(silence.current);
      silence.current = window.setTimeout(stop, SILENCE_MS);
    };
    recogniser.onerror = (event) => {
      if (event.error === 'aborted') return;
      failed = true;
      fail(speechErrorKey(event.error));
    };
    recogniser.onend = () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(silence.current);
      recognition.current = null;
      setListening(false);
      if (failed) return;
      if (!heard.current) return fail('emptyTranscript');
      prepare(heard.current);
    };
    try {
      recogniser.start();
    } catch {
      return fail('recording');
    }
    recognition.current = recogniser;
    setListening(true);
    timer.current = window.setTimeout(stop, MAX_SECONDS * 1000);
  }

  function stop() {
    recognition.current?.stop();
  }

  const ring = 'grid place-items-center rounded-full';
  return (
    <section aria-labelledby="voice-heading" className="flex min-h-dvh flex-col justify-between bg-primary-dark p-5 text-white">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link to="/" aria-label={t('close')} className="grid size-12 place-items-center rounded-full bg-white/12 text-white">
          <X aria-hidden="true" className="size-6" />
        </Link>
        <span className="tabular rounded-full bg-white/12 px-3 py-1.5 text-sm font-semibold">
          {languageNames[language]} · 0:{String(seconds).padStart(2, '0')} / 0:{MAX_SECONDS}
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 py-6">
        <div className={cn(ring, 'size-[220px]', listening ? 'mic-pulse bg-marigold/12' : 'bg-marigold/6')}>
          <div className={cn(ring, 'size-[168px] bg-marigold/18')}>
            <button type="button" onClick={listening ? stop : record} aria-pressed={listening}
              className={cn(ring, 'size-[116px] bg-marigold text-foreground shadow-xl focus-visible:outline-white')}>
              {listening ? <Square aria-hidden="true" className="size-10" fill="currentColor" /> : <Mic aria-hidden="true" className="size-12" strokeWidth={2.2} />}
              <span className="sr-only">{t(listening ? 'stop' : 'record')}</span>
            </button>
          </div>
        </div>
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h1 id="voice-heading" className="m-0 text-[28px] font-bold">{t(listening ? 'listeningTitle' : 'tapToSpeak')}</h1>
          <p className="m-0 text-on-primary-soft">{t(listening ? 'listeningHint' : 'speakHintShort')}</p>
        </div>
        <div aria-live="polite" aria-atomic="true" className="flex w-full flex-col gap-3">
          {transcript && <div className="rounded-2xl bg-white/8 p-4">
            <h2 className="sr-only">{t('transcript')}</h2>
            <p className="m-0 text-[21px] leading-relaxed font-medium" lang={language}>{transcript}</p>
          </div>}
          {error && <p role="alert" className="m-0 rounded-2xl bg-destructive-soft p-4 font-semibold text-destructive-ink">{t(error)}</p>}
          {feedback && <p className="m-0 rounded-2xl bg-marigold-soft p-4 font-semibold text-on-marigold-soft">{t(feedback)}</p>}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-col gap-2">
        {listening
          ? <Button variant="outline" className="border-0 text-primary-dark" onClick={stop}><Square fill="currentColor" />{t('doneSpeaking')}</Button>
          : <Button variant="outline" className="border-0 text-primary-dark" onClick={onManual}><PencilLine />{t('manualEntry')}</Button>}
        <p className="m-0 text-center text-xs text-on-primary-soft">{t('browserSpeechNote')}</p>
      </div>
    </section>
  );
}
