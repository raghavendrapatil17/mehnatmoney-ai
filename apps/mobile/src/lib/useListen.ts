// Speech to text with the phone's own recogniser (Android SpeechRecognizer, iOS Speech). No API keys.
// One tap starts it; it stops after a pause or 30 seconds and hands over the text. Nothing is stored (rule 8).
import { useEffect, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import type { Language } from '@core/format.ts';
import type { VoiceError } from '@core/i18n.ts';
import { listenLocale } from '@core/speechInput.ts';

export const MAX_SECONDS = 30;
export const SILENCE_MS = 2500;

function errorKey(code: string): VoiceError {
  switch (code) {
    // On a phone, "not allowed" is about the app's microphone permission or the phone's speech service, not a browser.
    case 'not-allowed': return 'micDenied';
    case 'service-not-allowed': return 'speechService';
    case 'audio-capture': return 'microphone';
    case 'network': return 'connection';
    case 'no-speech':
    case 'speech-timeout': return 'emptyTranscript';
    case 'language-not-supported': return 'unsupported';
    default: return 'recording';
  }
}

export function useListen(language: Language, onHeard: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<VoiceError | null>(null);
  const heard = useRef('');
  const failed = useRef(false);
  const active = useRef(false);
  const silence = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const limit = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const handler = useRef(onHeard);
  handler.current = onHeard;

  const clearTimers = () => {
    clearTimeout(silence.current);
    clearTimeout(limit.current);
  };

  useSpeechRecognitionEvent('result', (event) => {
    if (!active.current) return;
    heard.current = event.results[0]?.transcript?.trim() ?? heard.current;
    setTranscript(heard.current);
    clearTimeout(silence.current);
    silence.current = setTimeout(stop, SILENCE_MS);
  });
  useSpeechRecognitionEvent('error', (event) => {
    if (!active.current || event.error === 'aborted') return;
    failed.current = true;
    setError(errorKey(event.error));
  });
  useSpeechRecognitionEvent('end', () => {
    if (!active.current) return;
    active.current = false;
    clearTimers();
    setListening(false);
    if (failed.current) return;
    if (!heard.current) return setError('emptyTranscript');
    handler.current(heard.current);
  });

  useEffect(() => () => {
    clearTimers();
    if (active.current) ExpoSpeechRecognitionModule.abort();
  }, []);

  async function start() {
    setTranscript('');
    setError(null);
    heard.current = '';
    failed.current = false;
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) return setError('unsupported');
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      // Refused for good ("Don't ask again"): only the phone's settings can turn it back on.
      if (!permission.granted) return setError(permission.canAskAgain === false ? 'micSettings' : 'micDenied');
      active.current = true;
      ExpoSpeechRecognitionModule.start({
        lang: listenLocale(language), interimResults: true, continuous: true, maxAlternatives: 1, addsPunctuation: false,
      });
      setListening(true);
      limit.current = setTimeout(stop, MAX_SECONDS * 1000);
    } catch {
      active.current = false;
      setError('recording');
    }
  }

  function stop() {
    if (active.current) ExpoSpeechRecognitionModule.stop();
  }

  function cancel() {
    clearTimers();
    if (!active.current) return;
    active.current = false;
    ExpoSpeechRecognitionModule.abort();
    setListening(false);
  }

  return { listening, transcript, error, start, stop, cancel };
}
