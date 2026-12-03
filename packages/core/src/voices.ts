// Choosing a female or male reply voice from what the phone or browser offers, for both apps.
import type { VoicePreference } from './demoLedger.ts';
import type { Language } from './format.ts';

export type AvailableVoice = { id: string; name: string; language: string };

// Known voice names. Android's Google voices are codes such as "hi-in-x-hia-local": a and c are female, d and e male.
const female = /female|woman|heera|kalpana|swara|neerja|sapna|aditi|raveena|lekha|veena|priya|ananya|-x-(?:hi|en|kn)[ac]-|\bgoogle\b/i;
const male = /\bmale\b|\bman\b|madhur|hemant|ravi|prabhat|gagan|rishi|kumar|-x-(?:hi|en|kn)[de]-/i;

function genderOf(voice: AvailableVoice): VoicePreference | null {
  const name = voice.name + ' ' + voice.id;
  if (/female|woman/i.test(name)) return 'female';
  if (male.test(name)) return 'male';
  if (female.test(name)) return 'female';
  return null;
}

/**
 * The best voice for the language and preference, with the pitch to use. A voice of the chosen
 * gender is used at normal pitch; otherwise any voice for the language, with the pitch moved.
 */
export function pickVoice(voices: AvailableVoice[], language: Language, preference: VoicePreference) {
  const forLanguage = voices.filter((voice) => voice.language.toLowerCase().replace('_', '-').startsWith(language));
  if (!forLanguage.length) return null;
  // Indian accent first, then voices that work offline (network voices fail without internet).
  const indian = (voice: AvailableVoice) => (/-in\b/i.test(voice.language.replace('_', '-')) ? 0 : 2) + (/network/i.test(voice.id) ? 1 : 0);
  const sorted = [...forLanguage].sort((a, b) => indian(a) - indian(b));
  const match = sorted.find((voice) => genderOf(voice) === preference);
  if (match) return { id: match.id, pitch: 1, matched: true };
  return { id: sorted[0].id, pitch: preference === 'male' ? 0.7 : 1.2, matched: false };
}

/** A voice described for the worker: its gender if known, whether it works without internet, and a short label. */
export function describeVoice(voice: AvailableVoice, index: number) {
  const gender = genderOf(voice);
  // Android's Google voices end in "-local" (on the phone) or "-network" (needs internet, often clearer).
  const offline = !/network/i.test(voice.id + ' ' + voice.name);
  return { id: voice.id, gender, offline, number: index + 1 };
}

/**
 * The voices worth offering for a language, best first: Indian accent, then offline, then by name. At most 8, so the
 * list stays short.
 */
export function voicesFor(voices: AvailableVoice[], language: Language) {
  const forLanguage = voices.filter((voice) => voice.language.toLowerCase().replace('_', '-').startsWith(language));
  const score = (voice: AvailableVoice) => (/-in\b/i.test(voice.language.replace('_', '-')) ? 0 : 2) + (/network/i.test(voice.id) ? 1 : 0);
  return [...forLanguage].sort((a, b) => score(a) - score(b) || a.id.localeCompare(b.id)).slice(0, 8)
    .map((voice, index) => describeVoice(voice, index));
}
