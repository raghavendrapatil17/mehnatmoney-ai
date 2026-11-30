import type { Language } from '@core/format';
import type { VoicePreference } from '@core/demoLedger';
import { pickVoice } from '@core/voices';

let preferred: VoicePreference = 'female';

/** The worker's chosen reply voice (from their profile). */
export function setVoicePreference(voice: VoicePreference) {
  preferred = voice;
}

/**
 * Reads text aloud in the chosen language, in a female or male voice. When the device has only one
 * voice for the language, the pitch is lowered or raised instead. Returns false when no voice exists.
 */
export function speak(text: string, language: Language): boolean {
  const synthesis = typeof window === 'undefined' ? undefined : window.speechSynthesis;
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
