// Spoken replies (R11) with the phone's own text-to-speech. Text is always shown as well.
import * as Speech from 'expo-speech';
import type { Language } from '@core/format.ts';

export const speechLocale = (language: Language) => language === 'hi' ? 'hi-IN' : 'en-IN';

export function speak(text: string, language: Language) {
  Speech.stop().catch(() => undefined);
  Speech.speak(text, { language: speechLocale(language), rate: 0.95 });
}

export function stopSpeaking() {
  Speech.stop().catch(() => undefined);
}
