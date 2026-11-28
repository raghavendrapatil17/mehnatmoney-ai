import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Check, Clock, HandCoins, Hammer, Mic, PencilLine, Repeat, Undo2, Wallet } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { ConfirmActions, Facts, type Flash } from '@/components/diary';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  daysBetween, lastUndoable, oldestUnpaid, periodSummary, repeatableYesterday, todayInKolkata, type DiaryData, type Employer,
} from '@core/demoLedger';
import { formatDay, waitingFor } from '@core/dates';
import { formatMoney, paiseToInput, type Language } from '@core/format';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';
import type { EntryState } from '@/features/entries/EntryPage';
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates';
import { Guide } from './Guide';

/** PRD screen 2: total pending, this month's earnings, a large microphone button, and one-tap shortcuts. */
export function HomePage() {
  const { mode, data, busy, undo } = useDiary();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [confirmUndo, setConfirmUndo] = useState(Boolean((location.state as { undo?: boolean } | null)?.undo));
  if (!data) return <p>{t('loading')}</p>;

  const today = todayInKolkata();
  const yesterday = diaryDate('yesterday', today)!;
  const employers = data.employers.filter((employer) => !employer.archived);
  const pending = Object.values(data.balances).reduce((sum, balance) => sum + balance.pending, 0);
  const monthly = periodSummary(data.entries, today.slice(0, 7)).earned;
  const last = lastUndoable(data.entries);
  const repeat = repeatableYesterday(data.entries, today, yesterday)
    .filter((entry) => entry.work!.attendance !== 'absent' && employers.some((employer) => employer.id === entry.employerId));
  const workedToday = new Set(data.entries.filter((entry) => entry.kind === 'work' && !entry.voided && entry.day === today)
    .map((entry) => entry.employerId));

  async function confirm() {
    if (!last) return;
    if (await undo(last)) navigate('/', { replace: true, state: { notice: 'undone' } satisfies Flash });
  }

  const open = (prefill: EntryState['prefill']) => ({ to: '/entries/new', state: { prefill } satisfies EntryState });

  return <>
    <Guide />
    <section className="flex flex-col gap-4 rounded-xl bg-primary p-5 text-primary-foreground">
      <p className="m-0 text-sm font-bold">
        {t(mode === 'connected' ? 'connected' : 'demo')}{data.entries.some((entry) => entry.sample) && ' · ' + t('sample')}
      </p>
      <h1 className="m-0 text-2xl font-extrabold">{t('dashboard')}</h1>
      <dl className="m-0 grid grid-cols-2 gap-3">
        {[[t('totalPending'), pending], [t('monthly'), monthly]].map(([label, value]) =>
          <div key={label} className="rounded-lg bg-white/10 px-4 py-3">
            <dt className="text-sm font-semibold">{label}</dt>
            <dd className="m-0 text-3xl font-extrabold">{formatMoney(Number(value), language)}</dd>
          </div>)}
      </dl>
      <Link to="/voice" className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl bg-white text-xl font-extrabold text-primary no-underline shadow-md">
        <Mic aria-hidden="true" className="size-12" />{t('speakEntry')}
      </Link>
      <Button asChild variant="secondary" size="lg"><Link to="/entries/new"><PencilLine />{t('manualEntry')}</Link></Button>
    </section>

    {repeat.length > 0 && <Card>
      <CardTitle className="flex items-center gap-2"><Repeat aria-hidden="true" className="size-6 text-primary" />{t('sameAsYesterday')}</CardTitle>
      <div className="flex flex-col gap-2">
        {repeat.map((entry) => {
          const employer = employers.find((item) => item.id === entry.employerId)!;
          const work = entry.work!;
          return <Button key={entry.id} asChild variant="outline" size="lg" className="h-auto justify-start py-3 text-left whitespace-normal">
            <Link {...open({ kind: 'work', employerId: employer.id, attendance: work.attendance,
              amount: paiseToInput(work.rate), overtime: work.overtime ? paiseToInput(work.overtime) : '' })}>
              <span className="flex flex-col">
                <span>{t('sameAsYesterdayFor', { employer: employer.name })}</span>
                <small className="font-normal text-muted-foreground">
                  {t('sameAsYesterdayHint', { attendance: t(work.attendance), rate: formatMoney(work.rate, language) })}
                </small>
              </span>
            </Link>
          </Button>;
        })}
      </div>
    </Card>}

    {confirmUndo && last && <Card>
      <CardTitle>{t('confirmVoid')}</CardTitle>
      <Facts items={[[t(last.kind), formatMoney(last.amount, language)], [t('date'), formatDay(last.day, language, today)]]} />
      <ConfirmActions busy={busy} onConfirm={() => void confirm()} onCancel={() => setConfirmUndo(false)} />
    </Card>}

    <Card>
      <CardHeader><CardTitle>{t('balances')}</CardTitle></CardHeader>
      <CardContent>
        {employers.length === 0 && <>
          <p className="m-0">{t('emptyEmployers')}</p>
          <Button asChild size="lg" className="self-start"><Link to="/employers">{t('addEmployer')}</Link></Button>
        </>}
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {employers.map((employer) => <EmployerRow key={employer.id} employer={employer} today={today}
            worked={workedToday.has(employer.id)} open={open} data={data} language={language} />)}
        </ul>
        {last && !confirmUndo && <Button variant="outline" className="self-start" onClick={() => setConfirmUndo(true)}>
          <Undo2 />{t('undo')}
        </Button>}
      </CardContent>
    </Card>
  </>;
}

/** One employer on Home: balance, how long the oldest day has waited, and one-tap shortcuts. */
function EmployerRow({ employer, today, worked, open, data, language }: {
  employer: Employer; today: string; worked: boolean; data: DiaryData; language: Language;
  open: (prefill: EntryState['prefill']) => { to: string; state: EntryState };
}) {
    const balance = data.balances[employer.id] ?? { pending: 0, advance: 0 };
    const oldest = oldestUnpaid(data.dues, employer.id);
    const late = oldest ? daysBetween(oldest.day, today) > 7 : false;
    return <li className="flex flex-col gap-2 rounded-lg border p-3">
      <Link to={`/employers/${employer.id}`}
        className="flex min-h-12 items-center justify-between gap-3 font-semibold text-foreground no-underline hover:underline">
        <span className="text-lg">{employer.name}</span>
        <span>{t(balance.advance ? 'advanceHeld' : 'pending')} <strong className="text-lg">{formatMoney(balance.advance || balance.pending, language)}</strong></span>
      </Link>
      {oldest && <p className={cn('m-0 flex items-center gap-1 text-sm', late ? 'font-semibold text-destructive' : 'text-muted-foreground')}>
        <Clock aria-hidden="true" className="size-4" />{t('unpaidSince', { ago: waitingFor(oldest.day, today) })}
      </p>}
      <div className="grid grid-cols-3 gap-2">
        {worked
          ? <span className="flex min-h-12 items-center justify-center gap-1 rounded-lg bg-accent px-2 text-center text-sm font-semibold text-accent-foreground">
            <Check aria-hidden="true" className="size-4" />{t('todayRecorded')}
          </span>
          : <Button asChild variant="secondary" size="sm" className="h-auto min-h-12 flex-col gap-0.5 px-1 text-center whitespace-normal text-sm leading-tight">
            <Link {...open({ kind: 'work', employerId: employer.id })}><Hammer />{t('workedToday')}</Link>
          </Button>}
        <Button asChild variant="secondary" size="sm" className="h-auto min-h-12 flex-col gap-0.5 px-1 text-center whitespace-normal text-sm leading-tight">
          <Link {...open({ kind: 'payment', employerId: employer.id })}><Wallet />{t('gotPaid')}</Link>
        </Button>
        <Button asChild variant="secondary" size="sm" className="h-auto min-h-12 flex-col gap-0.5 px-1 text-center whitespace-normal text-sm leading-tight">
          <Link {...open({ kind: 'advance', employerId: employer.id })}><HandCoins />{t('advance')}</Link>
        </Button>
      </div>
    </li>;
}
