// Item 3: workers may speak a language the screens are not yet in (Gujarati, Punjabi, Odia). Speech recognition then
// listens in that language while the screens and spoken replies stay in the app language. Bhojpuri and Rajasthani
// speakers use Hindi recognition; the parser knows their common words.
import { locale, type Language } from './format.ts';

export const speakingLanguages = ['gu', 'pa', 'or'] as const;
export type SpeakingLanguage = typeof speakingLanguages[number];
/** Each language's own name, shown as it is in every app language. */
export const speakingLanguageNames: Record<SpeakingLanguage, string> = { gu: 'ગુજરાતી', pa: 'ਪੰਜਾਬੀ', or: 'ଓଡ଼ିଆ' };
export const SPEAKING_KEY = 'speaking-language';

let speaking: SpeakingLanguage | null = null;

/** A stored value as a speaking language, or null for "same as the app". */
export const asSpeakingLanguage = (value: unknown): SpeakingLanguage | null =>
  speakingLanguages.includes(value as SpeakingLanguage) ? value as SpeakingLanguage : null;

export function setSpeakingLanguage(value: unknown) {
  speaking = asSpeakingLanguage(value);
}

export const speakingLanguage = () => speaking;

/** The locale speech recognition listens in. */
export const listenLocale = (language: Language) => speaking ? `${speaking}-IN` : locale(language);
