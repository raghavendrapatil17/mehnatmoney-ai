import { useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, MessageCircle, Scale, Share2 } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Facts } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  if (!data) return <p>{t('loading')}</p>;

  const summary = monthSummary(data.entries, data.employers, month);
  const pending = Object.values(data.balances).reduce((sum, balance) => sum + balance.pending, 0);
  const money = (paise: number) => formatMoney(paise, language);
  const text = summaryText(language, month, summary, data.employers, data.balances);

  function go(delta: number) {
    setShared(null);
    setMonth(shiftMonth(month, delta));
  }

  return <>
    <Card>
      <CardTitle as="h1">{t('summary')}</CardTitle>
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" aria-label={t('previousMonth')} onClick={() => go(-1)}><ChevronLeft /></Button>
        <p className="m-0 text-xl font-bold" aria-live="polite">{formatMonth(month, language)}</p>
        <Button variant="outline" size="icon" aria-label={t('nextMonth')} disabled={month >= current} onClick={() => go(1)}><ChevronRight /></Button>
      </div>
      <Facts items={[
        [t('daysWorked'), summary.total.days], [t('earnedAmount'), money(summary.total.earned)],
        [t('received'), money(summary.total.received)], [t('advances'), money(summary.total.advances)],
        [t('deductions'), money(summary.total.deducted)], [t('pendingNow'), money(pending)],
      ]} />
      {summary.rows.length === 0 && <p className="m-0">{t('noActivity')}</p>}
      <div className="flex flex-wrap gap-3">
        <Button size="lg" onClick={() => void shareSummary(text).then(setShared)}><Share2 />{t('share')}</Button>
        <Button asChild size="lg" variant="outline">
          <a href={whatsappLink(text)} target="_blank" rel="noreferrer"><MessageCircle />{t('openWhatsApp')}</a>
        </Button>
      </div>
      {shared === 'copied' && <Alert>{t('shareCopied')}</Alert>}
      {shared === 'failed' && <Alert variant="destructive">{t('shareFailed')}</Alert>}
    </Card>

    {summary.rows.map((row) => {
      const employer = data.employers.find((item) => item.id === row.employerId);
      if (!employer) return null;
      const balance = data.balances[row.employerId] ?? { pending: 0, advance: 0 };
      return <Card key={row.employerId}>
        <CardHeader><CardTitle>{employer.name}</CardTitle></CardHeader>
        <CardContent>
          <Facts items={[
            [t('daysWorked'), row.days], [t('earnedAmount'), money(row.earned)],
            [t('received'), money(row.received)], [t('advances'), money(row.advances)],
            [t('deductions'), money(row.deducted)],
            [t(balance.advance ? 'advanceHeld' : 'pendingNow'), money(balance.advance || balance.pending)],
          ]} />
          <Button asChild variant="outline" className="self-start">
            <Link to="/compare" state={{ employerId: row.employerId, month } satisfies CompareState}><Scale />{t('compareLink')}</Link>
          </Button>
        </CardContent>
      </Card>;
    })}
  </>;
}
