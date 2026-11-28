import { useEffect, useRef, useState } from 'react';
import { Mic, PencilLine, Square } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { createRecognition, speechErrorKey, speechRecognitionAvailable, transcriptOf, type Recognition } from '@/lib/browserSpeech';
import type { Employer } from '@/lib/demoLedger';
import { todayInKolkata } from '@/lib/demoLedger';
import type { Language } from '@/lib/format';
import { understand } from '@/lib/ruleParser';
import { speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { t, type VoiceError } from '@/locales/i18n';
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
  onCommand: (command: VoiceCommand) => VoiceFeedback | null;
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
    answer(onCommand(understand(text, { today: todayInKolkata(), employers })));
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

  return (
    <Card aria-labelledby="voice-heading">
      <CardTitle as="h1" id="voice-heading">{t('voice')}</CardTitle>
      <p className="m-0">{t('instructions')}</p>
      <p className="m-0 text-sm text-muted-foreground">{t('browserSpeechNote')}</p>
      <button type="button" onClick={listening ? stop : record} aria-pressed={listening}
        className={cn('mx-auto flex size-40 flex-col items-center justify-center gap-2 rounded-full text-lg font-extrabold shadow-lg',
          'focus-visible:outline-none focus-visible:ring-[4px] focus-visible:ring-ring/50',
          listening ? 'animate-pulse bg-destructive text-white' : 'bg-primary text-primary-foreground')}>
        {listening ? <Square aria-hidden="true" className="size-12" /> : <Mic aria-hidden="true" className="size-14" />}
        {t(listening ? 'stop' : 'record')}
      </button>
      <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-3">
        {listening && <p className="m-0 text-center font-semibold">{t('listeningHint')}</p>}
        {transcript && <div className="rounded-lg bg-muted p-4">
          <h2 className="m-0 text-base font-semibold text-muted-foreground">{t('transcript')}</h2>
          <p className="m-0 text-lg" lang={language}>{transcript}</p>
        </div>}
        {error && <Alert variant="destructive">{t(error)}</Alert>}
        {feedback && <Alert>{t(feedback)}</Alert>}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" variant="outline" onClick={onManual}><PencilLine />{t('manualEntry')}</Button>
      </div>
    </Card>
  );
}
