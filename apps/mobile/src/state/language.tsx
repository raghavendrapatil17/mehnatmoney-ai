import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { i18next, setupI18n } from '@core/i18n.ts';
import { asLanguage, type Language } from '@core/format.ts';

const storageKey = 'mehnatmoney.language';
type LanguageValue = { language: Language; setLanguage: (next: Language) => void; ready: boolean };
const LanguageContext = createContext<LanguageValue | null>(null);

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used inside LanguageProvider');
  return value;
}

/** Hindi by default; the worker's choice is remembered on the phone. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('hi');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void AsyncStorage.getItem(storageKey).catch(() => null).then(async (saved) => {
      const initial: Language = asLanguage(saved);
      await setupI18n(initial);
      setLanguageState(initial);
      setReady(true);
    });
  }, []);

  const value = useMemo<LanguageValue>(() => ({
    language,
    ready,
    setLanguage: (next) => {
      void i18next.changeLanguage(next).then(() => setLanguageState(next));
      void AsyncStorage.setItem(storageKey, next).catch(() => undefined);
    },
  }), [language, ready]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
