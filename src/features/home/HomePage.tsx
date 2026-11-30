import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  Banknote, BriefcaseBusiness, CalendarDays, Check, ChevronRight, Clock, HandCoins, MessageCircleQuestion, Mic, PencilLine, PiggyBank,
  Repeat, Scale, Undo2, Wallet,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { cashInHand, savingsProgress } from '@core/money';
import { overdueEmployers, reminderMessage, weekReply, weekSummary } from '@core/insights';
import { whatsappLink } from '@core/share';
import { AlarmClock, Landmark, MessageCircle, Volume2 } from 'lucide-react';
import { cashReply } from '@core/reply';
import { speak } from '@/lib/speech';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Avatar, Chip, ConfirmActions, Facts, Stat, type Flash } from '@/components/diary';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import {
  daysBetween, lastUndoable, oldestUnpaid, periodSummary, repeatableYesterday, todayInKolkata, type DiaryData, type Employer,
} from '@core/demoLedger';
import { formatDay, waitingFor } from '@core/dates';
import { formatMoney, paiseToInput, type Language } from '@core/format';
import { cn } from '@/lib/utils';
import { languageNames, languages, t } from '@/locales/i18n';
import type { EntryState } from '@/features/entries/EntryPage';
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates';
import { Guide } from './Guide';

/** PRD screen 2: total pending as the hero, the microphone, and one-tap shortcuts per employer. */
export function HomePage() {
  const { mode, data, busy, undo } = useDiary();
  const { language, setLanguage } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [confirmUndo, setConfirmUndo] = useState(Boolean((location.state as { undo?: boolean } | null)?.undo));
  if (!data) return <p>{t('loading')}</p>;

  const money = (paise: number) => formatMoney(paise, language);
  const today = todayInKolkata();
  const month = today.slice(0, 7);
  const yesterday = diaryDate('yesterday', today)!;
  const employers = data.employers.filter((employer) => !employer.archived);
  const pending = Object.values(data.balances).reduce((sum, balance) => sum + balance.pending, 0);
  const owing = Object.values(data.balances).filter((balance) => balance.pending > 0).length;
  const earned = periodSummary(data.entries, month).earned;
  const received = data.entries.filter((entry) => !entry.voided && entry.day.startsWith(month)
    && (entry.kind === 'payment' || entry.kind === 'advance')).reduce((sum, entry) => sum + entry.amount, 0);
  const last = lastUndoable(data.entries);
  const cash = cashInHand(data.entries);
  const week = weekSummary(data.entries, today);
  const late = overdueEmployers(data, today);
  const goal = savingsProgress(data.entries, month, data.profile.goal);
  const repeat = repeatableYesterday(data.entries, today, yesterday)
    .filter((entry) => entry.work!.attendance !== 'absent' && employers.some((employer) => employer.id === entry.employerId));
  const workedToday = new Set(data.entries.filter((entry) => entry.kind === 'work' && !entry.voided && entry.day === today)
    .map((entry) => entry.employerId));

  async function confirm() {
    if (!last) return;
    if (await undo(last)) navigate('/', { replace: true, state: { notice: 'undone' } satisfies Flash });
  }

  const open = (prefill: EntryState['prefill']) => ({ to: '/entries/new', state: { prefill } satisfies EntryState });
  const next = languages[(languages.indexOf(language) + 1) % languages.length];

  return <>
    <header className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <Logo size={44} />
        <div className="min-w-0">
          <p className="m-0 truncate text-sm font-semibold text-muted-foreground">
            {data.profile.name ? t('greetingName', { name: data.profile.name }) : t(mode === 'connected' ? 'greeting' : 'demo')}
            {data.profile.name && mode === 'demo' && ' · ' + t('demo')}
            {data.entries.some((entry) => entry.sample) && ' · ' + t('sample')}
          </p>
          <h1 className="m-0 truncate text-xl leading-tight font-bold">{t('myDiary')}</h1>
        </div>
      </div>
      <button type="button" onClick={() => setLanguage(next)} aria-label={t('language') + ': ' + languageNames[next]}
        className="h-11 shrink-0 rounded-full border bg-card px-3 text-base font-semibold">{languageNames[language]}</button>
    </header>

    <Guide />

    <section className="flex flex-col gap-3.5 rounded-2xl bg-primary p-5 text-white">
      <div>
        <p className="m-0 text-[15px] font-medium text-on-primary-soft">{t('totalPending')}</p>
        <p className="tabular m-0 text-[46px] leading-tight font-bold">{money(pending)}</p>
        <p className="m-0 text-sm text-on-primary-soft">{owing ? t('fromEmployers', { count: owing }) : t('nothingPending')}</p>
      </div>
      <div className="h-px bg-white/20" />
      <div className="flex gap-2.5">
        <Stat inverse label={t('monthly')} value={money(earned)} />
        <Stat inverse label={t('receivedThisMonth')} value={money(received)} />
      </div>
    </section>

    <Button asChild variant="mic" size="lg" className="min-h-16 text-xl"><Link to="/voice"><Mic className="size-6!" />{t('speakEntry')}</Link></Button>
    <Button asChild variant="outline"><Link to="/entries/new"><PencilLine />{t('manualEntry')}</Link></Button>

    {late.map((item) => <section key={item.employer.id} aria-label={t('unpaidAlertTitle', { employer: item.employer.name, days: item.days })}
      className="flex flex-col gap-3 rounded-2xl border border-destructive/25 bg-destructive-soft p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-brand"><AlarmClock className="size-6" /></span>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-bold text-destructive-ink">{t('unpaidAlertTitle', { employer: item.employer.name, days: item.days })}</p>
          <p className="tabular m-0 text-xl font-bold">{money(item.due)}</p>
        </div>
      </div>
      <Button asChild variant="whatsapp">
        <a href={whatsappLink(reminderMessage(language, item, data.profile.name, today))} target="_blank" rel="noreferrer">
          <MessageCircle />{t('sendReminder')}</a>
      </Button>
    </section>)}

    <section aria-labelledby="week-title" className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 id="week-title" className="m-0 text-lg font-bold">{t('thisWeek')}</h2>
        <Button variant="ghost" size="sm" className="text-primary" onClick={() => speak(weekReply(language, week), language)}>
          <Volume2 />{t('hearWeek')}</Button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {([['daysWorked', String(week.days)], ['earnedAmount', money(week.earned)], ['received', money(week.received)], ['expense', money(week.spent)]] as const)
          .map(([key, value]) => <div key={key} className="flex min-w-0 flex-col rounded-xl bg-background px-2 py-2">
            <span className="truncate text-xs font-semibold text-muted-foreground">{t(key)}</span>
            <span className="tabular truncate text-[15px] font-bold">{value}</span>
          </div>)}
      </div>
    </section>

    <section aria-labelledby="cash-title" className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><Wallet className="size-6" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="cash-title" className="m-0 text-base font-semibold text-muted-foreground">{t('moneyInHand')}</h2>
          <p className={cn('tabular m-0 text-[28px] leading-tight font-bold', cash.inHand < 0 && 'text-destructive')}>
            {(cash.inHand < 0 ? '−' : '') + money(Math.abs(cash.inHand))}</p>
          <p className="tabular m-0 text-sm text-muted-foreground">{t('moneyInHandNote', { received: money(cash.received), spent: money(cash.spent) })}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="quick" className={quick}><Link to="/spend"><Wallet />{t('spendButton')}</Link></Button>
        <Button variant="quick" className={quick} onClick={() => speak(cashReply(language, cash, goal.goal ? goal : undefined), language)}>
          <MessageCircleQuestion />{t('askMoney')}</Button>
      </div>
    </section>

    <Link to="/settings#goal" className="flex flex-col gap-2.5 rounded-2xl border bg-card p-4 text-foreground no-underline shadow-sm">
      <span className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-marigold-soft text-on-marigold-soft"><PiggyBank className="size-6" /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-semibold text-muted-foreground">{t(goal.goal ? 'savingsGoal' : 'setGoal')}</span>
          <span className="tabular text-lg font-bold">{goal.goal ? t('goalProgress', { saved: money(Math.max(goal.saved, 0)), goal: money(goal.goal) }) : t('noGoal')}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
      </span>
      {goal.goal > 0 && <>
        <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-muted">
          <span className={cn('block h-full rounded-full', goal.reached ? 'bg-settled' : 'bg-marigold')} style={{ width: goal.percent + '%' }} />
        </span>
        <span className="text-sm font-semibold text-muted-foreground">
          {goal.reached ? t('goalReached') : t('goalLeft', { amount: money(goal.left) })} · {goal.percent}%</span>
      </>}
    </Link>

    <nav aria-label={t('quickLinks')} className="grid grid-cols-2 gap-2">
      {([['/calendar', CalendarDays, 'calendar'], ['/summary', PiggyBank, 'spendingThisMonth'], ['/compare', Scale, 'compare'], ['/schemes', Landmark, 'schemes']] as const)
        .map(([to, Icon, key]) => <Link key={to} to={to}
          className="flex min-h-22 flex-col items-center justify-center gap-1.5 rounded-2xl border bg-card px-1 text-center text-sm leading-tight font-semibold text-foreground no-underline shadow-sm">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-secondary text-primary"><Icon className="size-5" /></span>
          {t(key)}
        </Link>)}
    </nav>

    {repeat.map((entry) => {
      const employer = employers.find((item) => item.id === entry.employerId)!;
      const work = entry.work!;
      return <Link key={entry.id} {...open({ kind: 'work', employerId: employer.id, attendance: work.attendance,
        amount: paiseToInput(work.rate), overtime: work.overtime ? paiseToInput(work.overtime) : '' })}
        className="flex items-center gap-3 rounded-xl border bg-card p-4 text-foreground no-underline">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-marigold-soft text-on-marigold-soft"><Repeat className="size-5" /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <strong>{t('sameAsYesterdayFor', { employer: employer.name })}</strong>
          <span className="text-sm text-muted-foreground">{t('sameAsYesterdayHint', { attendance: t(work.attendance), rate: money(work.rate) })}</span>
        </span>
        <span className="rounded-lg bg-secondary px-3 py-2 text-sm font-bold text-primary">{t('recordIt')}</span>
      </Link>;
    })}

    {confirmUndo && last && <Card>
      <CardTitle>{t('confirmVoid')}</CardTitle>
      <Facts items={[[t(last.kind), money(last.amount)], [t('date'), formatDay(last.day, language, today)]]} />
      <ConfirmActions busy={busy} onConfirm={() => void confirm()} onCancel={() => setConfirmUndo(false)} />
    </Card>}

    <div className="mt-1 flex items-baseline justify-between">
      <h2 className="m-0 text-xl font-bold">{t('employers')}</h2>
      <Link to="/employers" className="font-semibold text-primary no-underline">{t('seeAll')}</Link>
    </div>

    {employers.length === 0 && <Card>
      <p className="m-0">{t('emptyEmployers')}</p>
      <Button asChild><Link to="/employers">{t('addEmployer')}</Link></Button>
    </Card>}
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {employers.map((employer) => <EmployerRow key={employer.id} employer={employer} today={today}
        worked={workedToday.has(employer.id)} open={open} data={data} language={language} />)}
    </ul>

    {last && !confirmUndo && <Button variant="outline" onClick={() => setConfirmUndo(true)}><Undo2 />{t('undo')}</Button>}
  </>;
}

const quick = 'h-auto min-h-16 flex-col gap-0.5 px-1 text-center whitespace-normal text-sm leading-tight';

/** One employer: balance, how long the oldest day has waited, and three one-tap shortcuts. */
function EmployerRow({ employer, today, worked, open, data, language }: {
  employer: Employer; today: string; worked: boolean; data: DiaryData; language: Language;
  open: (prefill: EntryState['prefill']) => { to: string; state: EntryState };
}) {
  const balance = data.balances[employer.id] ?? { pending: 0, advance: 0 };
  const oldest = oldestUnpaid(data.dues, employer.id);
  const late = oldest ? daysBetween(oldest.day, today) > 7 : false;
  return <li className="flex flex-col gap-3 rounded-xl border bg-card p-4">
    <Link to={`/employers/${employer.id}`} className="flex items-center gap-3 text-foreground no-underline">
      <Avatar name={employer.name} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-lg font-bold">{employer.name}</span>
        {worked ? <Chip tone="settled" icon={Check} label={t('todayRecorded')} />
          : oldest && <Chip tone={late ? 'red' : 'grey'} icon={Clock} label={t('unpaidSince', { ago: waitingFor(oldest.day, today) })} />}
      </span>
      <span className="flex flex-col items-end">
        <span className="text-xs font-semibold text-muted-foreground">{t(balance.advance ? 'advanceHeld' : 'pending')}</span>
        <span className="tabular text-[21px] font-bold">{formatMoney(balance.advance || balance.pending, language)}</span>
      </span>
    </Link>
    <div className="grid grid-cols-3 gap-2">
      {worked
        ? <span className={cn('flex flex-col items-center justify-center rounded-xl bg-muted font-semibold text-muted-foreground', quick)}>
          <BriefcaseBusiness aria-hidden="true" className="size-5" />{t('workedToday')}
        </span>
        : <Button asChild variant="quick" className={quick}>
          <Link {...open({ kind: 'work', employerId: employer.id })}><BriefcaseBusiness />{t('workedToday')}</Link>
        </Button>}
      <Button asChild variant="quick" className={quick}>
        <Link {...open({ kind: 'payment', employerId: employer.id })}><Banknote />{t('gotPaid')}</Link>
      </Button>
      <Button asChild variant="quick" className={quick}>
        <Link {...open({ kind: 'advance', employerId: employer.id })}><HandCoins />{t('advance')}</Link>
      </Button>
    </div>
  </li>;
}
