// The browser's own speech recognition (Web Speech API). No API key: Chrome uses Google's speech
// service and Safari uses Apple's. The app never stores or logs the audio or the transcript.
import type { Language } from '@core/format';
import { listenLocale } from '@core/speechInput';

type Alternative = { transcript: string };
type Result = { isFinal: boolean; length: number; [index: number]: Alternative };
export type RecognitionEvent = { resultIndex: number; results: { length: number; [index: number]: Result } };
export type RecognitionError = { error: string };

export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionError) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => Recognition;

function recognitionClass(): RecognitionConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const scope = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

export function speechRecognitionAvailable() {
  return Boolean(recognitionClass());
}

/** A recogniser for India Hindi or India English, returning live and final text. */
export function createRecognition(language: Language): Recognition | null {
  const Recognition = recognitionClass();
  if (!Recognition) return null;
  const recognition = new Recognition();
  recognition.lang = listenLocale(language);
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  return recognition;
}

/** Joins every result so far into one transcript. */
export function transcriptOf(event: RecognitionEvent) {
  let text = '';
  for (let index = 0; index < event.results.length; index++) text += event.results[index][0]?.transcript ?? '';
  return text.replace(/\s+/g, ' ').trim();
}

/** Maps Web Speech API error codes to the app's message keys. */
export function speechErrorKey(code: string) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed': return 'permission' as const;
    case 'audio-capture': return 'microphone' as const;
    case 'network': return 'connection' as const;
    case 'no-speech': return 'emptyTranscript' as const;
    case 'language-not-supported': return 'unsupported' as const;
    default: return 'recording' as const;
  }
}
