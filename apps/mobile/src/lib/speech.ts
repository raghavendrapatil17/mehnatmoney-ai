// Spoken replies (R11) with the phone's own text-to-speech, in the worker's chosen female or male voice.
// Text is always shown as well. When the phone has only one voice for the language, the pitch is moved instead.
import * as Speech from 'expo-speech';
import { locale, type Language } from '@core/format.ts';
import type { VoicePreference } from '@core/demoLedger.ts';
import { pickVoice, type AvailableVoice } from '@core/voices.ts';

export const speechLocale = (language: Language) => locale(language);

let preferred: VoicePreference = 'female';
let voices: AvailableVoice[] | null = null;

export function setVoicePreference(voice: VoicePreference) {
  preferred = voice;
}

async function available() {
  if (!voices) {
    const list = await Speech.getAvailableVoicesAsync().catch(() => []);
    voices = list.map((voice) => ({ id: voice.identifier, name: voice.name, language: voice.language }));
  }
  return voices;
}

export function speak(text: string, language: Language) {
  Speech.stop().catch(() => undefined);
  void available().then((list) => {
    const choice = pickVoice(list, language, preferred);
    Speech.speak(text, {
      language: speechLocale(language), rate: 0.95,
      voice: choice?.id, pitch: choice?.pitch ?? (preferred === 'male' ? 0.7 : 1.2),
    });
  });
}

export function stopSpeaking() {
  Speech.stop().catch(() => undefined);
}
