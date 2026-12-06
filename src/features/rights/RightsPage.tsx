import { Phone, Scale, Volume2 } from 'lucide-react';
import { useLanguage } from '@/app/language';
import { Button } from '@/components/ui/button';
import { helplines, rightsTopics } from '@core/advice';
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
    <section aria-labelledby="helplines" className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm">
      <h2 id="helplines" className="m-0 text-lg font-bold">{t('helplinesTitle')}</h2>
      <p className="m-0 text-sm text-muted-foreground">{t('helplinesNote')}</p>
      <ul className="m-0 flex list-none flex-col p-0">
        {helplines.map((line) => <li key={line.id} className="border-b last:border-0">
          <a href={'tel:' + line.number} aria-label={t('help_' + line.id) + ', ' + t('callNumber', { number: line.number })}
            className="flex min-h-14 items-center gap-3 py-2 text-foreground no-underline">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Phone className="size-5" /></span>
            <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{t('help_' + line.id)}</span>
            <span className="tabular text-lg font-bold text-primary">{line.number}</span>
          </a>
        </li>)}
      </ul>
    </section>
  </>;
}
