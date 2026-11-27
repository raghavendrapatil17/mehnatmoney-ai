import { createContext, useContext } from 'react';
import type { Language } from '@/lib/format';

export const LanguageContext = createContext<{ language: Language; setLanguage: (next: Language) => void } | null>(null);

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used inside LanguageContext');
  return value;
}
