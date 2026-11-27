import { Button } from '@/components/ui/button';
import { t } from '@/locales/i18n';
import { useLanguage } from './language';

export function LanguageSwitch() {
  const { language, setLanguage } = useLanguage();
  return <div role="group" aria-label={t('language')} className="flex gap-1">
    {(['hi', 'en'] as const).map((item) => <Button key={item} size="sm" lang={item}
      variant={language === item ? 'secondary' : 'ghost'} aria-pressed={language === item}
      onClick={() => setLanguage(item)}>{t(item === 'hi' ? 'hindi' : 'english')}</Button>)}
  </div>;
}
