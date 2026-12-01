import { Scale, Volume2 } from 'lucide-react';
import { useLanguage } from '@/app/language';
import { Button } from '@/components/ui/button';
import { rightsTopics } from '@core/advice';
import { speak } from '@/lib/speech';
import { t } from '@/locales/i18n';

/** Item 10: answers about wage rights, only from fixed, checked text (rule 9). Also reachable by voice. */
export function RightsPage() {
  const { language } = useLanguage();
  return <>
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary"><Scale className="size-6" /></span>
      <div>
        <h1 className="m-0 text-2xl font-bold">{t('rightsTitle')}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t('rightsNote')}</p>
      </div>
    </div>
    {rightsTopics.map((topic) => <section key={topic} aria-labelledby={'rights-' + topic}
      className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm">
      <h2 id={'rights-' + topic} className="m-0 text-lg font-bold">{t(`rights_${topic}_q`)}</h2>
      <p className="m-0 text-base leading-relaxed">{t(`rights_${topic}_a`)}</p>
      <Button variant="quick" className="self-start" onClick={() => speak(t(`rights_${topic}_q`) + ' ' + t(`rights_${topic}_a`), language)}>
        <Volume2 />{t('read')}</Button>
    </section>)}
  </>;
}
