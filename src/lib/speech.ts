import type { Language } from '@core/format';
import type { VoicePreference } from '@core/demoLedger';
import { pickVoice } from '@core/voices';

let preferred: VoicePreference = 'female';

/** The worker's chosen reply voice (from their profile). */
export function setVoicePreference(voice: VoicePreference) {
  preferred = voice;
}

const synthesis = typeof window === 'undefined' ? undefined : window.speechSynthesis;

// Chrome loads its voices a moment after the page opens: getVoices() is empty until "voiceschanged".
// Asking once at start makes the browser begin loading, so the first tap on "Listen" can already speak.
let voicesLoaded = Boolean(synthesis?.getVoices().length);
let waiting: (() => void) | null = null;
synthesis?.addEventListener?.('voiceschanged', () => {
  voicesLoaded = true;
  const next = waiting;
  waiting = null;
  next?.();
});

function speakNow(text: string, language: Language): boolean {
  if (!synthesis) return false;
  const voices = synthesis.getVoices();
  const choice = pickVoice(voices.map((voice, index) => ({ id: String(index), name: voice.name + ' ' + (voice.voiceURI ?? ''),
    language: voice.lang })), language, preferred);
  const voice = choice && voices[Number(choice.id)];
  if (!choice || !voice) return false;
  const phrase = new SpeechSynthesisUtterance(text);
  phrase.voice = voice;
  phrase.lang = voice.lang;
  phrase.pitch = choice.pitch;
  synthesis.cancel();
  synthesis.speak(phrase);
  return true;
}

/**
 * Reads text aloud in the chosen language, in a female or male voice. When the device has only one
 * voice for the language, the pitch is lowered or raised instead. Returns false when no voice exists.
 * If the browser has not finished loading its voices, it waits for them (up to 3 seconds) and returns true;
 * `onMissing` is then called if no voice for the language turns up.
 */
export function speak(text: string, language: Language, onMissing?: () => void): boolean {
  if (!synthesis) return false;
  if (voicesLoaded || synthesis.getVoices().length) {
    voicesLoaded = true;
    return speakNow(text, language);
  }
  let done = false;
  waiting = () => {
    if (done) return;
    done = true;
    if (!speakNow(text, language)) onMissing?.();
  };
  setTimeout(() => {
    if (done) return;
    done = true;
    waiting = null;
    if (!speakNow(text, language)) onMissing?.();
  }, 3000);
  return true;
}
