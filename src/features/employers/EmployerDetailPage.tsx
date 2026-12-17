import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ChevronLeft, Clock, FileText, PencilLine, Scale } from 'lucide-react';
import { payPatternLines, statementHtml } from '@core/insights';
import { advancePlan, lateSummary, upcomingPayDays, wagePeriods, type WagePeriod } from '@core/wages';
import { parsePaise } from '@core/demoLedger';
import { paiseToInput } from '@core/format';
import { Gavel, Save } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useSnackbar } from '@/components/Snackbar';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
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
import { LetterPanel } from './LetterPanel';
import { Breakdown } from '@/components/Breakdown';
import { AskConfirm } from './AskConfirm';
import { MinWageNote } from '@/components/MinWage';
import { EmployerPhone, EmployerRate } from '@/components/EmployerPhone';

const employerTabs = ['pending', 'history', 'more'] as const;
type EmployerTab = typeof employerTabs[number];

/** PRD screen 5 (detail): balance, unpaid days, history and cancelling an entry. */
export function EmployerDetailPage() {
  const { id = '' } = useParams();
  const { data, busy, undo, saveTerms } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [cancelling, setCancelling] = useState<Entry | null>(null);
  const current = data?.employers.find((item) => item.id === id);
  const [period, setPeriod] = useState<WagePeriod>(current?.period ?? 'day');
  const [cut, setCut] = useState(current?.advanceCut ? paiseToInput(current.advanceCut) : '');
  const [termsError, setTermsError] = useState(false);
  // The long page is split: unpaid days first (what the worker is owed), then history, then phone and terms.
  const [tab, setTab] = useState<EmployerTab>('pending');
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
  const lawLate = lateSummary(data, employer, today);
  const plan = advancePlan(balance.advance, employer.advanceCut);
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
          <h1 className="m-0 text-2xl font-bold">{employer.name}</h1>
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
        <Link to="/compare" state={{ employerId, month: latestStatement?.day.slice(0, 7) } satisfies CompareState}><Scale />{t('compareShort')}</Link>
      </Button>
      <Button variant="quick" onClick={() => printHtml(statementHtml(data, employerId, language, data.profile, today))}>
        <FileText />{t('downloadStatement')}</Button>
      <Button variant="quick" onClick={() => printHtml(statementHtml(data, employerId, language, data.profile, today, undefined, true))}>
        <Gavel />{t('complaintPack')}</Button>
    </div>
    {(() => {
      const payday = upcomingPayDays(data, today).find((item) => item.employer.id === employerId);
      return payday ? <p className="m-0 rounded-xl bg-secondary p-3 font-semibold text-primary">{t('paydayNext', {
        date: formatDay(payday.dueBy, language, today), amount: formatMoney(payday.amount, language) })}</p> : null;
    })()}
    <MinWageNote rate={employer.rate} minimum={data.profile.minWage} language={language} />
    {/* Money past its legal date stays above the tabs, always in view. */}
    {lawLate.amount > 0 && <div className="flex flex-col gap-1 rounded-xl border border-destructive/25 bg-destructive-soft p-3">
      <p className="m-0 font-bold text-destructive-ink">{t('lawLate', { amount: formatMoney(lawLate.amount, language), days: lawLate.days })}</p>
      <p className="m-0 text-sm text-foreground/80">{t('lawNote')}</p>
    </div>}

    <div role="tablist" aria-label={employer.name} className="grid grid-cols-3 gap-1 rounded-2xl bg-secondary p-1"
      onKeyDown={(event) => {
        // Left and right arrows move between the tabs, as in any tab list.
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        const next = employerTabs[(employerTabs.indexOf(tab) + step + employerTabs.length) % employerTabs.length];
        setTab(next);
        document.getElementById('employer-tab-' + next)?.focus();
      }}>
      {employerTabs.map((item) => <button key={item} id={'employer-tab-' + item} type="button" role="tab" aria-selected={tab === item}
        aria-controls="employer-panel" tabIndex={tab === item ? 0 : -1} onClick={() => setTab(item)}
        className={cn('min-h-12 rounded-xl px-1 text-[15px] leading-tight font-semibold',
          tab === item ? 'bg-card font-bold text-foreground shadow-sm' : 'text-muted-foreground')}>
        {item === 'pending' ? t('tabPending', { count: unpaid.length }) : t(item === 'history' ? 'tabHistory' : 'tabMore')}
      </button>)}
    </div>
    <div id="employer-panel" role="tabpanel" aria-labelledby={'employer-tab-' + tab} className="flex flex-col gap-4">
      {tab === 'pending' && <>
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
        <Breakdown data={data} employerId={employerId} language={language} />
        <AskConfirm employer={employer} language={language} today={today}
          defaultFrom={oldestUnpaid(data.dues, employerId)?.day ?? today.slice(0, 8) + '01'} />
        {balance.pending > 0 && <LetterPanel data={data} employer={employer} language={language} today={today} />}
        {plan && <p className="m-0 rounded-xl bg-marigold-soft p-3 font-semibold text-on-marigold-soft">
          {t('advancePlanText', { left: formatMoney(plan.left, language), days: plan.days, cut: formatMoney(plan.cut, language) })}</p>}
      </>}
      {tab === 'history' && <>
        {cancelling && <Card>
          <CardTitle>{t('confirmVoid')}</CardTitle>
          <Facts items={[[t(cancelling.kind), formatMoney(cancelling.amount, language)], [t('date'), formatDay(cancelling.day, language, today)]]} />
          <ConfirmActions busy={busy} onConfirm={() => void confirmCancel()} onCancel={() => setCancelling(null)} />
        </Card>}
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
      </>}
      {tab === 'more' && <>
        <EmployerPhone employer={employer} />
        <EmployerRate employer={employer} language={language} />
        {(() => {
          const lines = payPatternLines(data, employer);
          return lines.length ? <section aria-label={t('payPatternTitle', { name: employer.name })} className="flex flex-col gap-1 rounded-xl border bg-card p-3">
            <h2 className="m-0 flex items-center gap-2 text-lg font-bold"><Clock aria-hidden="true" className="size-5 text-primary" />
              {t('payPatternTitle', { name: employer.name })}</h2>
            {lines.map((line) => <p key={line} className="m-0">{line}</p>)}
            <p className="m-0 text-sm text-muted-foreground">{t('payPatternNote')}</p>
          </section> : null;
        })()}
        <form className="flex flex-col gap-3 rounded-2xl border bg-card p-4" onSubmit={(event) => {
          event.preventDefault();
          const paise = cut.trim() ? parsePaise(cut) : 0;
          if (paise === null) return setTermsError(true);
          setTermsError(false);
          void saveTerms(employerId, period, paise || undefined).then((saved) => { if (saved) snackbar.show(t('termsSaved')); });
        }}>
          <h2 className="m-0 text-lg font-bold">{t('payTerms')}</h2>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2 font-semibold">{t('wagePeriod')}</legend>
            <div className="grid grid-cols-3 gap-2">
              {wagePeriods.map((item) => <button key={item} type="button" aria-pressed={period === item} onClick={() => setPeriod(item)}
                className={cn('min-h-12 rounded-lg border-2 font-semibold', period === item ? 'border-primary bg-accent text-primary' : 'border-input')}>
                {t('period_' + item)}</button>)}
            </div>
          </fieldset>
          <Label>{t('advanceCut')}<Input inputMode="decimal" placeholder={t('optional')} value={cut} onChange={(event) => setCut(event.target.value)} /></Label>
          {termsError && <p role="alert" className="m-0 font-semibold text-destructive">{t('invalid')}</p>}
          <Button type="submit" variant="outline" disabled={busy}><Save />{t('saveTerms')}</Button>
        </form>
      </>}
    </div>
  </>;
}
