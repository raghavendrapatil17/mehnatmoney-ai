import type { Language } from '@core/format';

/** Reads text aloud in the chosen language. Returns false when no suitable voice exists. */
export function speak(text: string, language: Language): boolean {
  const synthesis = typeof window === 'undefined' ? undefined : window.speechSynthesis;
  const voice = synthesis?.getVoices().find((item) => item.lang.toLowerCase().startsWith(language));
  if (!synthesis || !voice) return false;
  const phrase = new SpeechSynthesisUtterance(text);
  phrase.voice = voice;
  phrase.lang = voice.lang;
  synthesis.cancel();
  synthesis.speak(phrase);
  return true;
}
