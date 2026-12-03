// Spoken replies (R11) with the phone's own text-to-speech, in the worker's chosen female or male voice.
// Text is always shown as well. When the phone has only one voice for the language, the pitch is moved instead.
// The worker can also pick a particular voice per language and a slower speed (Settings → Language and voice).
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { locale, type Language } from '@core/format.ts';
import type { VoicePreference } from '@core/demoLedger.ts';
import { pickVoice, voicesFor, type AvailableVoice } from '@core/voices.ts';

export const speechLocale = (language: Language) => locale(language);

const CHOSEN = 'reply-voice-';
const SPEED = 'reply-speed';
let preferred: VoicePreference = 'female';
let voices: AvailableVoice[] | null = null;
let chosen: Partial<Record<Language, string>> = {};
let slow = false;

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

/** Loads the worker's chosen voices and speed; call once at start. */
export async function loadSpeechSettings(languages: Language[]) {
  const pairs = await Promise.all(languages.map(async (language) => [language, await AsyncStorage.getItem(CHOSEN + language)] as const));
  chosen = Object.fromEntries(pairs.filter(([, id]) => id));
  slow = await AsyncStorage.getItem(SPEED) === 'slow';
}

/** The phone's voices for a language, best first (Indian, offline), with the chosen one. Re-reads the list. */
export async function voiceChoices(language: Language) {
  voices = null;
  return { voices: voicesFor(await available(), language), chosen: chosen[language] ?? null };
}

export async function chooseVoice(language: Language, id: string | null) {
  if (id) chosen[language] = id;
  else delete chosen[language];
  if (id) await AsyncStorage.setItem(CHOSEN + language, id);
  else await AsyncStorage.removeItem(CHOSEN + language);
}

export const speechSlow = () => slow;
export async function setSpeechSlow(value: boolean) {
  slow = value;
  await AsyncStorage.setItem(SPEED, value ? 'slow' : 'normal');
}

function say(text: string, language: Language, voiceId?: string) {
  Speech.stop().catch(() => undefined);
  void available().then((list) => {
    const picked = voiceId ?? chosen[language];
    const own = picked && list.some((voice) => voice.id === picked) ? { id: picked, pitch: 1 } : pickVoice(list, language, preferred);
    Speech.speak(text, {
      language: speechLocale(language), rate: slow ? 0.75 : 0.95,
      voice: own?.id, pitch: own?.pitch ?? (preferred === 'male' ? 0.7 : 1.2),
    });
  });
}

export function speak(text: string, language: Language) {
  say(text, language);
}

/** Plays a sample in one particular voice (for the voice picker). */
export function previewVoice(text: string, language: Language, voiceId: string | null) {
  say(text, language, voiceId ?? undefined);
}

export function stopSpeaking() {
  Speech.stop().catch(() => undefined);
}
