import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Clock, PencilLine, Scale } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { ConfirmActions, Facts, type Flash } from '@/components/diary';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { daysBetween, oldestUnpaid, todayInKolkata, type Entry } from '@/lib/demoLedger';
import { formatDay, waitingFor } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { CompareState } from '@/features/compare/ComparePage';
import type { EntryState } from '@/features/entries/EntryPage';
import { formatMoney, formatMonth } from '@/lib/format';
import { t } from '@/locales/i18n';

/** PRD screen 5 (detail): balance, unpaid days, history and cancelling an entry. */
export function EmployerDetailPage() {
  const { id = '' } = useParams();
  const { data, busy, undo } = useDiary();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [cancelling, setCancelling] = useState<Entry | null>(null);
  if (!data) return <p>{t('loading')}</p>;
  const employer = data.employers.find((item) => item.id === id);
  if (!employer) return <Card><p className="m-0">{t('employerNotFound')}</p>
    <Button asChild variant="outline" className="self-start"><Link to="/employers">{t('back')}</Link></Button></Card>;

  const employerId = employer.id;
  const balance = data.balances[employerId] ?? { pending: 0, advance: 0 };
  const unpaid = data.dues.filter((due) => due.employerId === employerId && due.due > 0);
  const history = data.entries.filter((entry) => entry.employerId === employerId).slice().reverse();
  const today = todayInKolkata();
  const oldest = oldestUnpaid(data.dues, employerId);
  const latestStatement = data.entries.findLast((entry) => entry.kind === 'statement' && !entry.voided && entry.employerId === employerId);
  const cancellable = (entry: Entry) => !entry.voided && !entry.sample && Boolean(entry.commandId);

  async function confirmCancel() {
    if (!cancelling) return;
    if (await undo(cancelling)) {
      setCancelling(null);
      navigate(`/employers/${employerId}`, { replace: true, state: { notice: 'undone' } satisfies Flash });
    }
  }

  return <>
    <Card>
      <CardTitle as="h1">{employer.name}</CardTitle>
      <Facts items={[[t('rate'), formatMoney(employer.rate, language)], [t('pending'), formatMoney(balance.pending, language)],
        [t('advanceHeld'), formatMoney(balance.advance, language)]]} />
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg"><Link to="/entries/new" state={{ prefill: { employerId } } satisfies EntryState}><PencilLine />{t('move')}</Link></Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/compare" state={{ employerId, month: latestStatement?.day.slice(0, 7) } satisfies CompareState}><Scale />{t('compareLink')}</Link>
        </Button>
        <Button asChild size="lg" variant="ghost"><Link to="/employers">{t('back')}</Link></Button>
      </div>
      {oldest && <div className={cn('flex flex-col gap-1 rounded-lg p-3', daysBetween(oldest.day, today) > 7 ? 'bg-destructive/10' : 'bg-muted')}>
        <p className="m-0 flex items-center gap-2 font-semibold"><Clock aria-hidden="true" className="size-5" />
          {t('oldestUnpaid', { day: formatDay(oldest.day, language, today), ago: waitingFor(oldest.day, today) })}</p>
        <p className="m-0 text-sm text-muted-foreground">{t('overdueNote')}</p>
      </div>}
    </Card>

    {cancelling && <Card>
      <CardTitle>{t('confirmVoid')}</CardTitle>
      <Facts items={[[t(cancelling.kind), formatMoney(cancelling.amount, language)], [t('date'), formatDay(cancelling.day, language, today)]]} />
      <ConfirmActions busy={busy} onConfirm={() => void confirmCancel()} onCancel={() => setCancelling(null)} />
    </Card>}

    <Card>
      <CardHeader><CardTitle>{t('unpaidDays')}</CardTitle></CardHeader>
      <CardContent>
        {unpaid.length === 0 ? <p className="m-0">{t('noUnpaidDays')}</p>
          : <ul className="m-0 flex list-none flex-col gap-1 p-0">{unpaid.map((due) =>
            <li key={due.workLogId} className="flex justify-between gap-3 border-b py-2 last:border-0">
              <span>{formatDay(due.day, language, today)}</span>
              <span>{t('unpaid')} <strong>{formatMoney(due.due, language)}</strong>
                {due.due !== due.earned && <small className="text-muted-foreground"> / {formatMoney(due.earned, language)}</small>}</span>
            </li>)}</ul>}
      </CardContent>
    </Card>

    <Card>
      <CardHeader><CardTitle>{t('history')}</CardTitle></CardHeader>
      <CardContent>
        {history.length === 0 && <p className="m-0">{t('noEntries')}</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">{history.map((entry) =>
          <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-2 last:border-0">
            <div className="flex flex-col">
              <strong className={entry.voided ? 'line-through' : undefined}>{t(entry.kind)}</strong>
              <small className="text-muted-foreground">
                {entry.kind === 'statement' ? formatMonth(entry.day.slice(0, 7), language) : formatDay(entry.day, language, today)}{entry.sample && ' · ' + t('sample')}{entry.voided && ' · ' + t('cancelled')}
              </small>
            </div>
            <strong>{formatMoney(entry.amount, language)}</strong>
            {cancellable(entry) &&
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setCancelling(entry)}>{t('voidEntry')}</Button>}
          </li>)}</ul>
      </CardContent>
    </Card>
  </>;
}
