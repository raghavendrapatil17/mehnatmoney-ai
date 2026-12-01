// Item 3: speak Gujarati, Punjabi or Odia while the screens stay in the app language.
import { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SPEAKING_KEY, setSpeakingLanguage, speakingLanguage, speakingLanguageNames, speakingLanguages } from '@core/speechInput.ts';
import { t } from '@core/i18n.ts';
import { Choice } from '@/components/ui';

/** Restores the worker's speaking language at start-up. */
export async function loadSpeakingLanguage() {
  setSpeakingLanguage(await AsyncStorage.getItem(SPEAKING_KEY).catch(() => null));
}

export function SpeakingLanguageChoice() {
  const [value, setValue] = useState<string>(speakingLanguage() ?? 'same');
  const choose = (next: string) => {
    setValue(next);
    setSpeakingLanguage(next);
    if (next !== 'same') void AsyncStorage.setItem(SPEAKING_KEY, next);
    else void AsyncStorage.removeItem(SPEAKING_KEY);
  };
  const options = [{ value: 'same', label: t('speechSame') },
    ...speakingLanguages.map((code) => ({ value: code as string, label: speakingLanguageNames[code] }))];
  return <Choice label={t('speechLanguage')} options={options} value={value} onChange={choose} />;
}
