import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import type { Language } from '@core/format';
import { createRecognition, speechErrorKey, speechRecognitionAvailable, transcriptOf, type Recognition } from '@/lib/browserSpeech';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

/**
 * A mic beside a text box, for people who find typing hard: tap, say the name, and it is written in the box.
 * The browser's own speech service turns speech into text; nothing is stored or sent anywhere else (rule 8).
 */
export function SayButton({ language, onText, className }: { language: Language; onText: (text: string) => void; className?: string }) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => () => recognition.current?.abort(), []);
  if (!speechRecognitionAvailable()) return null;

  function start() {
    if (listening) return recognition.current?.stop();
    const next = createRecognition(language);
    if (!next) return;
    let heard = '';
    next.continuous = false;
    next.onresult = (event) => { heard = transcriptOf(event); };
    next.onerror = (event) => { if (event.error !== 'aborted') setError(speechErrorKey(event.error)); };
    next.onend = () => {
      setListening(false);
      const text = heard.replace(/[।॥.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
      if (text) onText(text.slice(0, 80));
    };
    setError(null);
    recognition.current = next;
    setListening(true);
    try {
      next.start();
    } catch {
      setListening(false);
      setError('recording');
    }
  }

  return <span className={cn('flex flex-col gap-1', className)}>
    <button type="button" onClick={start} aria-pressed={listening}
      className={cn('flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 text-base font-bold',
        listening ? 'border-destructive bg-destructive-soft text-destructive' : 'border-marigold bg-marigold-soft text-on-marigold-soft')}>
      {listening ? <Square aria-hidden="true" className="size-5" /> : <Mic aria-hidden="true" className="size-5" />}
      {t(listening ? 'listeningTitle' : 'sayIt')}
    </button>
    {error && <span role="alert" className="text-sm font-semibold text-destructive">{t(error)}</span>}
  </span>;
}
