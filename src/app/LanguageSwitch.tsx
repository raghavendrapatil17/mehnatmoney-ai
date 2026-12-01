import { ChevronDown, Languages } from 'lucide-react';
import { languageNames, languages, t } from '@/locales/i18n';
import type { Language } from '@core/format';
import { cn } from '@/lib/utils';
import { useLanguage } from './language';

/** The app language as a dropdown. `compact` is the small pill for page headers. */
export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useLanguage();
  return <label className={cn('relative flex items-center', compact ? 'shrink-0' : 'w-full')}>
    <span className="sr-only">{t('chooseLanguage')}</span>
    {!compact && <Languages aria-hidden="true" className="pointer-events-none absolute left-4 size-5 text-primary" />}
    <select value={language} onChange={(event) => setLanguage(event.target.value as Language)}
      className={cn('w-full appearance-none border bg-card font-semibold text-foreground',
        compact ? 'h-11 rounded-full pr-8 pl-3 text-base' : 'h-14 rounded-xl border-2 pr-12 pl-12 text-lg')}>
      {languages.map((item) => <option key={item} value={item} lang={item}>{languageNames[item]}</option>)}
    </select>
    <ChevronDown aria-hidden="true" className={cn('pointer-events-none absolute', compact ? 'right-2.5 size-4' : 'right-4 size-5')} />
  </label>;
}
