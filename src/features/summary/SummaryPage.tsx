import { useState } from 'react';
import { count } from '@/lib/usage';
import { Link } from 'react-router';
import { CalendarDays, ChevronLeft, ChevronRight, Image as ImageIcon, MessageCircle, Scale, Wallet } from 'lucide-react';
import { sharePicture, summaryPicture } from '@/lib/shareImage';
import { shareCard } from '@core/insights';
import { useSnackbar } from '@/components/Snackbar';
import { categoryStyle } from '@/components/categories';
import { spendingSummary } from '@core/money';
import { cn } from '@/lib/utils';
import { useDiary, useDiscrepancy } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Avatar, Facts, Stat } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { monthSummary, todayInKolkata } from '@core/demoLedger';
import { formatMoney, formatMonth, shiftMonth } from '@core/format';
import { shareSummary, summaryText, whatsappLink } from '@/lib/share';
import { t } from '@/locales/i18n';
import type { CompareState } from '@/features/compare/ComparePage';

/** P1 monthly summary: days, earned, received, advances and deductions per employer, with a WhatsApp share. */
export function SummaryPage() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const current = todayInKolkata().slice(0, 7);
  // Open on the latest month with entries, so the demo's October sample shows straight away.
  const latest = data?.entries.filter((entry) => !entry.voided && entry.day <= todayInKolkata())
    .reduce((max, entry) => entry.day.slice(0, 7) > max ? entry.day.slice(0, 7) : max, '') || current;
  const [month, setMonth] = useState(latest);
  const [shared, setShared] = useState<'shared' | 'copied' | 'failed' | null>(null);
  const snackbar = useSnackbar();
  if (!data) return <p>{t('loading')}</p>;

  const summary = monthSummary(data.entries, data.employers, month);
  const pending = Object.values(data.balances).reduce((sum, balance) => sum + balance.pending, 0);
  const money = (paise: number) => formatMoney(paise, language);
  const spending = spendingSummary(data.entries, month);
  const text = summaryText(language, month, summary, data.employers, data.balances);

  async function sendPicture() {
    try {
      const blob = await summaryPicture(shareCard(data!, month, language, todayInKolkata()));
      count('picture_shared');
      await sharePicture(blob, text);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      snackbar.show(t('shareImageFailed'));
      setShared(await shareSummary(text));
    }
  }

  function go(delta: number) {
    setShared(null);
    setMonth(shiftMonth(month, delta));
  }

  const share = summary.total.earned ? Math.min(100, Math.round(summary.total.received * 100 / summary.total.earned)) : 0;
  return <>
    <h1 className="m-0 text-2xl font-bold">{t('summary')}</h1>
    <section className="flex flex-col gap-4 rounded-2xl bg-primary p-5 text-white">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label={t('previousMonth')} onClick={() => go(-1)}
          className="grid size-12 place-items-center rounded-full bg-white/12"><ChevronLeft aria-hidden="true" /></button>
        <p className="m-0 text-xl font-bold" aria-live="polite">{formatMonth(month, language)}</p>
        <button type="button" aria-label={t('nextMonth')} disabled={month >= current} onClick={() => go(1)}
          className="grid size-12 place-items-center rounded-full bg-white/12 disabled:opacity-40"><ChevronRight aria-hidden="true" /></button>
      </div>
      <div>
        <p className="m-0 text-[15px] font-medium text-on-primary-soft">{t('earnedAmount')}</p>
        <p className="tabular m-0 text-[42px] leading-tight font-bold">{money(summary.total.earned)}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-marigold" style={{ width: share + '%' }} />
        </div>
        <p className="tabular m-0 text-sm text-on-primary-soft">{t('received')} {share}%</p>
      </div>
      <div className="flex gap-2.5">
        <Stat inverse label={t('daysWorked')} value={summary.total.days} />
        <Stat inverse label={t('received')} value={money(summary.total.received)} />
      </div>
    </section>
    <Facts items={[
      [t('advances'), money(summary.total.advances)], [t('deductions'), money(summary.total.deducted)],
      [t('pendingNow'), money(pending)],
    ]} />
    {summary.rows.length === 0 && <Card><p className="m-0">{t('noActivity')}</p></Card>}
    <section aria-labelledby="spending-title" className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 id="spending-title" className="m-0 flex items-center gap-2 text-lg font-bold">
          <Wallet aria-hidden="true" className="size-5 text-brand" />{t('spendingThisMonth')}</h2>
        <span className="tabular text-xl font-bold">{money(spending.total)}</span>
      </div>
      {spending.total === 0 ? <p className="m-0 text-muted-foreground">{t('noSpending')}</p>
        : <ul className="m-0 flex list-none flex-col gap-2.5 p-0">{spending.byCategory.map(([category, amount]) => {
          const style = categoryStyle[category];
          return <li key={category} className="flex items-center gap-3">
            <span aria-hidden="true" className={cn('grid size-9 shrink-0 place-items-center rounded-full', style.tone)}><style.icon className="size-4.5" /></span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex justify-between gap-2 text-[15px] font-semibold"><span>{t('cat_' + category)}</span>
                <span className="tabular">{money(amount)}</span></span>
              <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                <span className={cn('block h-full rounded-full', style.bar)} style={{ width: Math.max(4, Math.round(amount * 100 / spending.total)) + '%' }} />
              </span>
            </span>
          </li>;
        })}</ul>}
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="quick"><Link to="/spend"><Wallet />{t('spendButton')}</Link></Button>
        <Button asChild variant="quick"><Link to="/calendar"><CalendarDays />{t('calendar')}</Link></Button>
      </div>
    </section>
    <div className="flex flex-col gap-2.5">
      <Button asChild variant="whatsapp">
        <a href={whatsappLink(text)} target="_blank" rel="noreferrer"><MessageCircle />{t('openWhatsApp')}</a>
      </Button>
      <Button variant="whatsapp" onClick={() => void sendPicture()}><ImageIcon />{t('shareImage')}</Button>
    </div>
    {shared === 'copied' && <Alert>{t('shareCopied')}</Alert>}
    {shared === 'failed' && <Alert variant="destructive">{t('shareFailed')}</Alert>}

    {summary.rows.map((row) => {
      const employer = data.employers.find((item) => item.id === row.employerId);
      if (!employer) return null;
      const balance = data.balances[row.employerId] ?? { pending: 0, advance: 0 };
      return <Card key={row.employerId}>
        <div className="flex items-center gap-3">
          <Avatar name={employer.name} />
          <h2 className="m-0 flex-1 text-lg font-bold">{employer.name}</h2>
          <span className="flex flex-col items-end">
            <span className="text-xs font-semibold text-muted-foreground">{t(balance.advance ? 'advanceHeld' : 'pendingNow')}</span>
            <span className="tabular text-xl font-bold">{money(balance.advance || balance.pending)}</span>
          </span>
        </div>
        <Facts items={[
          [t('daysWorked'), row.days], [t('earnedAmount'), money(row.earned)],
          [t('received'), money(row.received)], [t('advances'), money(row.advances)],
          [t('deductions'), money(row.deducted)],
        ]} />
        <StatementNote employerId={row.employerId} month={month} />
        <Button asChild variant="quick">
          <Link to="/compare" state={{ employerId: row.employerId, month } satisfies CompareState}><Scale />{t('compareLink')}</Link>
        </Button>
      </Card>;
    })}
  </>;
}

/**
 * When the employer has given a figure for this month, what they said and the possible shortfall, right on the card
 * (the same numbers as the Compare page), so a worker sees money that may be missing without another tap.
 */
function StatementNote({ employerId, month }: { employerId: string; month: string }) {
  const { language } = useLanguage();
  const summary = useDiscrepancy(employerId, month);
  if (!summary || summary.loading || summary.stated == null) return null;
  const difference = summary.expected - summary.stated;
  return <div role="note" className={cn('flex flex-col gap-0.5 rounded-xl p-3',
    difference > 0 ? 'bg-marigold-soft text-on-marigold-soft' : 'bg-secondary text-foreground')}>
    <span className="text-sm">{t('stated')} {formatMoney(summary.stated, language)}</span>
    <strong className="tabular text-lg">{difference === 0 ? t('noDifference')
      : t(difference > 0 ? 'shortfall' : 'higher') + ' ' + formatMoney(Math.abs(difference), language)}</strong>
  </div>;
}
