import { Landmark, Volume2 } from 'lucide-react';
import { useLanguage } from '@/app/language';
import { Button } from '@/components/ui/button';
import { schemeKeys } from '@core/strings.law';
import { speak } from '@/lib/speech';
import { t } from '@/locales/i18n';
import { SchemeCheck } from './SchemeCheck';

const parts = ['what', 'who', 'bring', 'where'] as const;
const labels = { what: 'schemeWhat', who: 'schemeWho', bring: 'schemeBring', where: 'schemeWhere' } as const;

/** Short spoken guides to government schemes for workers. Fixed, checked text; nothing about the worker is sent. */
export function SchemesPage() {
  const { language } = useLanguage();
  return <>
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary"><Landmark className="size-6" /></span>
      <div>
        <h1 className="m-0 text-2xl font-bold">{t('schemes')}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t('schemesIntro')}</p>
      </div>
    </div>
    <SchemeCheck />
    {schemeKeys.map((key) => {
      const text = (part: string) => t(`scheme_${key}_${part}`);
      return <section key={key} aria-labelledby={'scheme-' + key} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
        <h2 id={'scheme-' + key} className="m-0 text-xl font-bold">{text('name')}</h2>
        <dl className="m-0 flex flex-col gap-2.5">
          {parts.map((part) => <div key={part}>
            <dt className="text-sm font-bold text-primary">{t(labels[part])}</dt>
            <dd className="m-0 text-base leading-relaxed">{text(part)}</dd>
          </div>)}
        </dl>
        <Button variant="quick" onClick={() => speak([text('name'), ...parts.map((part) => t(labels[part]) + ': ' + text(part))].join('. '), language)}>
          <Volume2 />{t('read')}</Button>
      </section>;
    })}
    <p className="m-0 rounded-xl bg-marigold-soft p-3 text-sm font-semibold text-on-marigold-soft">{t('schemesCheck')}</p>
  </>;
}
