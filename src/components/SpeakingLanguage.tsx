import { useState } from 'react';
import { SPEAKING_KEY, setSpeakingLanguage, speakingLanguage, speakingLanguageNames, speakingLanguages } from '@core/speechInput';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

/** Restores the worker's speaking language at start-up. */
export function loadSpeakingLanguage() {
  setSpeakingLanguage(localStorage.getItem(SPEAKING_KEY));
}

/** Item 3: speak Gujarati, Punjabi or Odia while the screens stay in the app language. */
export function SpeakingLanguageChoice() {
  const [value, setValue] = useState<string>(speakingLanguage() ?? '');
  const choose = (next: string) => {
    setValue(next);
    setSpeakingLanguage(next);
    if (next) localStorage.setItem(SPEAKING_KEY, next);
    else localStorage.removeItem(SPEAKING_KEY);
  };
  const options = [['', t('speechSame')], ...speakingLanguages.map((code) => [code, speakingLanguageNames[code]])];
  return <div className="flex flex-col gap-2">
    <span className="text-lg font-bold">{t('speechLanguage')}</span>
    <div role="radiogroup" aria-label={t('speechLanguage')} className="grid grid-cols-2 gap-2">
      {options.map(([code, label]) => <button key={code || 'same'} type="button" role="radio" aria-checked={value === code} onClick={() => choose(code)}
        className={cn('min-h-12 rounded-xl border-2 px-2 font-semibold whitespace-normal', value === code ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>
        {label}</button>)}
    </div>
  </div>;
}
