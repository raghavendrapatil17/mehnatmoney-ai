import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Eye } from 'lucide-react';
import { LanguageSwitch } from '@/app/LanguageSwitch';
import { useLanguage } from '@/app/language';
import { Logo } from '@/components/Logo';
import { Alert } from '@/components/ui/alert';
import { formatDay } from '@core/dates';
import { daysText } from '@core/insights';
import { formatMoney } from '@core/format';
import { getFamilyView, supabase } from '@/lib/supabaseDiary';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

/**
 * The page a family member opens from the worker's link (no login): what each employer owes and the last 30 days.
 * Read only: nothing here can change any record, and the worker can stop the link at any time.
 */
export function FamilyPage() {
  const { token = '' } = useParams();
  const { language } = useLanguage();
  const view = useQuery({ queryKey: ['family-view', token], queryFn: () => getFamilyView(token), enabled: Boolean(supabase), retry: 1 });
  const money = (paise: number) => formatMoney(paise, language);
  const data = view.data;
  const owed = data?.employers.reduce((sum, row) => sum + row.pending_paise, 0) ?? 0;

  return <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 bg-background px-5 py-6">
    <header className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2.5 font-bold text-primary"><Logo size={32} />{t('brand')}</span>
      <LanguageSwitch compact />
    </header>
    {view.isPending && supabase ? <p>{t('loading')}</p>
      : !data ? <Alert variant="destructive">{t('familyViewGone')}</Alert>
      : <>
        <div>
          <h1 className="m-0 text-2xl font-bold [overflow-wrap:anywhere]">{t('familyViewTitle')}</h1>
          {data.worker_name && <p className="m-0 font-semibold text-muted-foreground [overflow-wrap:anywhere]">{t('familyViewOf', { name: data.worker_name })}</p>}
        </div>
        <p className="m-0 flex gap-2 rounded-xl bg-secondary p-3 text-[15px]"><Eye aria-hidden="true" className="size-5 shrink-0 text-primary" />{t('familyViewIntro')}</p>
        <section aria-labelledby="family-owed" className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm">
          <h2 id="family-owed" className="m-0 text-lg font-bold">{t('familyViewOwed')}</h2>
          <p className="tabular m-0 text-[28px] leading-tight font-bold text-brand">{money(owed)}</p>
          <ul className="m-0 flex list-none flex-col p-0">
            {data.employers.map((row) => <li key={row.name} className="flex items-center gap-3 border-b py-2.5 last:border-0">
              <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{row.name}</span>
              <span className={cn('tabular text-right font-bold', row.pending_paise === 0 && 'text-settled')}>
                {row.advance_paise > 0 ? t('familyViewAdvance') + ': ' + money(row.advance_paise) : money(row.pending_paise)}</span>
            </li>)}
          </ul>
        </section>
        <section aria-labelledby="family-recent" className="flex flex-col gap-1 rounded-2xl border bg-card p-4 shadow-sm">
          <h2 id="family-recent" className="m-0 text-lg font-bold">{t('familyViewRecent')}</h2>
          <p className="m-0">{t('familyViewDays', { days: daysText(data.days_x2), earned: money(data.earned_paise), received: money(data.received_paise) })}</p>
        </section>
        <p className="m-0 text-sm text-muted-foreground">{t('familyActive', { date: formatDay(data.expires_at.slice(0, 10), language, data.as_of) })}</p>
      </>}
  </main>;
}
