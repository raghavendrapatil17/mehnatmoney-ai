import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ChevronLeft, Clock, FileText, PencilLine, Scale } from 'lucide-react';
import { statementHtml } from '@core/insights';
import { printHtml } from '@/lib/print';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Avatar, Chip, ConfirmActions, Facts, type Flash } from '@/components/diary';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { daysBetween, oldestUnpaid, todayInKolkata, type Entry } from '@core/demoLedger';
import { formatDay, waitingFor } from '@core/dates';
import type { CompareState } from '@/features/compare/ComparePage';
import type { EntryState } from '@/features/entries/EntryPage';
import { formatMoney, formatMonth } from '@core/format';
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

  const late = oldest ? daysBetween(oldest.day, today) > 7 : false;
  return <>
    <Link to="/employers" className="flex w-fit items-center gap-1 font-semibold text-primary no-underline">
      <ChevronLeft aria-hidden="true" className="size-5" />{t('back')}
    </Link>
    <section className="flex flex-col gap-4 rounded-2xl bg-primary p-5 text-white">
      <div className="flex items-center gap-3">
        <Avatar name={employer.name} size={52} />
        <div className="min-w-0">
          <h1 className="m-0 truncate text-2xl font-bold">{employer.name}</h1>
          <p className="tabular m-0 text-sm text-on-primary-soft">{t('rate')} {formatMoney(employer.rate, language)}</p>
        </div>
      </div>
      <div>
        <p className="m-0 text-[15px] font-medium text-on-primary-soft">{t(balance.advance ? 'advanceHeld' : 'pending')}</p>
        <p className="tabular m-0 text-[42px] leading-tight font-bold">{formatMoney(balance.advance || balance.pending, language)}</p>
      </div>
      {oldest && <Chip tone={late ? 'red' : 'marigold'} icon={Clock}
        label={t('unpaidSince', { ago: waitingFor(oldest.day, today) })} />}
    </section>
    {oldest && <p className="m-0 text-sm text-muted-foreground">
      {t('oldestUnpaid', { day: formatDay(oldest.day, language, today), ago: waitingFor(oldest.day, today) })} {t('overdueNote')}
    </p>}
    <div className="grid grid-cols-2 gap-2.5">
      <Button asChild><Link to="/entries/new" state={{ prefill: { employerId } } satisfies EntryState}><PencilLine />{t('move')}</Link></Button>
      <Button asChild variant="outline">
        <Link to="/compare" state={{ employerId, month: latestStatement?.day.slice(0, 7) } satisfies CompareState}><Scale />{t('compareLink')}</Link>
      </Button>
      <Button variant="quick" className="col-span-2" onClick={() => printHtml(statementHtml(data, employerId, language, data.profile, today))}>
        <FileText />{t('downloadStatement')}</Button>
    </div>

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
