import { Button } from '@/components/ui/button';
import { languageNames, languages, t } from '@/locales/i18n';
import { useLanguage } from './language';

export function LanguageSwitch() {
  const { language, setLanguage } = useLanguage();
  return <div role="group" aria-label={t('language')} className="grid grid-cols-3 gap-2">
    {languages.map((item) => <Button key={item} size="sm" lang={item} className="min-h-12"
      variant={language === item ? 'secondary' : 'outline'} aria-pressed={language === item}
      onClick={() => setLanguage(item)}>{languageNames[item]}</Button>)}
  </div>;
}
