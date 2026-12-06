import { Link } from 'react-router';
import { count } from '@/lib/usage';
import { Search, Camera, CalendarDays, ChevronRight, DatabaseBackup, HandCoins, MessageCircleQuestion, PiggyBank, Scale, Users, Wallet } from 'lucide-react';
import { InsightsCard } from '@/components/Insights';
import { daysText, financialYear, monthlyReportHtml, weekReply, weekSummary, yearIncome, yearIncomeHtml } from '@core/insights';
import { printHtml } from '@/lib/print';
import { formatMonth, shiftMonth } from '@core/format';
import { FileText, Landmark } from 'lucide-react';
import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { advancePlan } from '@core/wages';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { categoryStyle } from '@/components/categories';
import { Button } from '@/components/ui/button';
import { todayInKolkata } from '@core/demoLedger';
import { formatDay } from '@core/dates';
import { formatMoney } from '@core/format';
import { cashInHand, savingsProgress, spendingSummary } from '@core/money';
import { cashReply } from '@core/reply';
import { totalOwed } from '@core/loans';
import { speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

const quick = 'h-auto min-h-16 flex-col gap-0.5 px-1 text-center whitespace-normal text-sm leading-tight';

/** The Money tab: money in hand, the savings goal, this month's spending by category, and recent spending. */
export function MoneyPage() {
  const { data } = useDiary();
  const { language } = useLanguage();
  if (!data) return <p>{t('loading')}</p>;
  const money = (paise: number) => formatMoney(paise, language);
  const today = todayInKolkata();
  const month = today.slice(0, 7);
  const cash = cashInHand(data.entries);
  const owed = totalOwed(data.entries);
  const goal = savingsProgress(data.entries, month, data.profile.goal);
  const spending = spendingSummary(data.entries, month);
  const advances = data.employers.filter((employer) => !employer.archived && (data.balances[employer.id]?.advance ?? 0) > 0)
    .map((employer) => ({ employer, advance: data.balances[employer.id].advance, plan: advancePlan(data.balances[employer.id].advance, employer.advanceCut) }));
  const week = weekSummary(data.entries, today);
  const reportMonths = [0, 1, 2, 3, 4, 5].map((back) => shiftMonth(month, -back));
  const recent = data.entries.filter((entry) => (entry.kind === 'expense' || entry.kind === 'income') && !entry.voided).slice(-8).reverse();

  return <>
    <h1 className="m-0 text-2xl font-bold">{t('moneyTab')}</h1>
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
      <div className="grid grid-cols-3 gap-2">
        <Button asChild variant="quick" className={quick}><Link to="/spend"><Wallet />{t('spendButton')}</Link></Button>
        <Button asChild variant="quick" className={quick}><Link to="/spend" state={{ income: true }}><HandCoins />{t('addMoney')}</Link></Button>
        <Button variant="quick" className={quick} onClick={() => speak(cashReply(language, cash, goal.goal ? goal : undefined), language)}>
          <MessageCircleQuestion />{t('askMoney')}</Button>
      </div>
      <Link to="/loans" className="flex min-h-14 items-center gap-3 rounded-xl bg-background px-3 py-2 font-semibold no-underline text-foreground">
        <Scale aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="[overflow-wrap:anywhere]">{t('loansTitle')}</span>
          {owed > 0 && <span className="tabular text-sm font-normal text-muted-foreground">{t('loanTotal', { amount: money(owed) })}</span>}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      </Link>
    </section>

    <section aria-labelledby="week-title" className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 id="week-title" className="m-0 text-lg font-bold">{t('thisWeek')}</h2>
        <Button variant="ghost" size="sm" className="text-primary" onClick={() => speak(weekReply(language, week), language)}>
          <Volume2 />{t('hearWeek')}</Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {([['daysWorked', String(week.days)], ['earnedAmount', money(week.earned)], ['received', money(week.received)], ['expense', money(week.spent)]] as const)
          .map(([key, value]) => <div key={key} className="flex min-w-0 flex-col rounded-xl bg-background px-3 py-2">
            <span className="text-xs font-semibold text-muted-foreground">{t(key)}</span>
            <span className="tabular text-lg font-bold">{value}</span>
          </div>)}
      </div>
    </section>

    <InsightsCard data={data} today={today} language={language} />
    <MonthlyReportButton months={reportMonths} onPrint={(chosen) => { count('report_made'); printHtml(monthlyReportHtml(data, chosen, language, data.profile, today)); }} />
    <IncomeProof />
    {advances.length > 0 && <section aria-labelledby="advances-title" className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm">
      <h2 id="advances-title" className="m-0 flex items-center gap-2 text-lg font-bold"><HandCoins aria-hidden="true" className="size-5 text-primary" />{t('advanceRepaying')}</h2>
      {advances.map(({ employer, advance, plan }) => <Link key={employer.id} to={'/employers/' + employer.id}
        className="flex flex-col gap-0.5 rounded-xl bg-background p-3 text-foreground no-underline">
        <span className="flex justify-between gap-2 font-semibold"><span>{employer.name}</span><span className="tabular">{money(advance)}</span></span>
        {plan && <span className="text-sm text-muted-foreground">{t('advancePlanText', { left: money(plan.left), days: plan.days, cut: money(plan.cut) })}</span>}
      </Link>)}
    </section>}

    <section aria-labelledby="tools-title" className="flex flex-col gap-2">
      <h2 id="tools-title" className="m-0 text-lg font-bold">{t('moreTools')}</h2>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="quick" className={quick}><Link to="/team"><Users />{t('team')}</Link></Button>
        <Button asChild variant="quick" className={quick}><Link to="/rights"><Scale />{t('rightsTitle')}</Link></Button>
        <Button asChild variant="quick" className={quick}><Link to="/scan"><Camera />{t('scanPhoto')}</Link></Button>
        <Button asChild variant="quick" className={quick}><Link to="/backup"><DatabaseBackup />{t('backup')}</Link></Button>
        <Button asChild variant="quick" className={cn(quick, 'col-span-2')}><Link to="/history"><Search />{t('historyTitle')}</Link></Button>
      </div>
    </section>

    <Link to="/settings/money#goal" className="flex flex-col gap-2.5 rounded-2xl border bg-card p-4 text-foreground no-underline shadow-sm">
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

    <section aria-labelledby="spend-month" className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 id="spend-month" className="m-0 text-lg font-bold">{t('spendingThisMonth')}</h2>
        <span className="tabular text-xl font-bold">{money(spending.total)}</span>
      </div>
      {spending.total === 0 ? <p className="m-0 text-muted-foreground">{t('noSpending')}</p>
        : <ul className="m-0 flex list-none flex-col gap-2.5 p-0">{spending.byCategory.map(([category, amount]) => {
          const style = categoryStyle[category];
          return <li key={category} className="flex items-center gap-3">
            <span aria-hidden="true" className={cn('grid size-9 shrink-0 place-items-center rounded-full', style.tone)}><style.icon className="size-4.5" /></span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex justify-between gap-2 text-[15px] font-semibold"><span>{t('cat_' + category)}</span><span className="tabular">{money(amount)}</span></span>
              <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                <span className={cn('block h-full rounded-full', style.bar)} style={{ width: Math.max(4, Math.round(amount * 100 / spending.total)) + '%' }} />
              </span>
            </span>
          </li>;
        })}</ul>}
    </section>

    {recent.length > 0 && <section aria-labelledby="spend-recent" className="flex flex-col gap-1 rounded-2xl border bg-card p-4 shadow-sm">
      <h2 id="spend-recent" className="m-0 mb-1 text-lg font-bold">{t('history')}</h2>
      <ul className="m-0 flex list-none flex-col p-0">{recent.map((entry) => {
        const style = categoryStyle[entry.category ?? 'other'];
        return <li key={entry.id} className="flex items-center gap-3 border-b py-2.5 last:border-0">
          <span aria-hidden="true" className={cn('grid size-9 shrink-0 place-items-center rounded-full', style.tone)}><style.icon className="size-4.5" /></span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold">{entry.kind === 'income' ? t('income') + ' · ' + t(entry.category === 'family' ? 'incomeFamily' : 'incomeOther') : t('cat_' + (entry.category ?? 'other'))}</span>
            <span className="text-sm text-muted-foreground">{formatDay(entry.day, language, today)}{entry.sample ? ' · ' + t('sample') : ''}</span>
          </span>
          <span className={cn('tabular font-bold', entry.kind === 'income' && 'text-settled')}>{entry.kind === 'income' ? '+' : '−'}{money(entry.amount)}</span>
        </li>;
      })}</ul>
    </section>}

    <Button asChild variant="outline"><Link to="/calendar"><CalendarDays />{t('calendar')}</Link></Button>
  </>;
}

/** Yearly income proof (PDF) for a bank, loan or scheme form: pick a financial year, see the totals, print it. */
function IncomeProof() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const today = todayInKolkata();
  const current = financialYear(today);
  const [start, setStart] = useState(current);
  if (!data) return null;
  const year = yearIncome(data, start);
  const money = (paise: number) => formatMoney(paise, language);
  return <section aria-labelledby="income-proof-title" className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm">
    <h2 id="income-proof-title" className="m-0 flex items-center gap-2 text-lg font-bold"><Landmark aria-hidden="true" className="size-5 text-primary" />
      {t('incomeProofTitle')}</h2>
    <p className="m-0 text-sm text-muted-foreground">{t('incomeProofIntro')}</p>
    <label className="flex flex-col gap-1 font-semibold">{t('financialYearPick')}
      <select value={start} onChange={(event) => setStart(Number(event.target.value))} className="h-12 rounded-xl border-2 border-input bg-background px-3 text-base">
        {[current, current - 1, current - 2].map((value) => <option key={value} value={value}>{`${value}–${String((value + 1) % 100).padStart(2, '0')}`}</option>)}
      </select>
    </label>
    <p className="m-0 font-semibold">{t('incomeProofSummary', { days: daysText(year.halfDays), earned: money(year.earned), received: money(year.received) })}</p>
    <Button variant="outline" disabled={!year.employers.length}
      onClick={() => { count('report_made'); printHtml(yearIncomeHtml(data, start, language, data.profile, today)); }}>
      <FileText />{t('incomeProofButton')}</Button>
  </section>;
}

/** Monthly report (PDF): pick a month, then print or save it as a PDF. */
function MonthlyReportButton({ months, onPrint }: { months: string[]; onPrint: (month: string) => void }) {
  const { language } = useLanguage();
  const [chosen, setChosen] = useState(months[0]);
  return <section className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm">
    <label className="flex flex-col gap-1 font-semibold">{t('reportTitle')}
      <select value={chosen} onChange={(event) => setChosen(event.target.value)} className="h-12 rounded-xl border-2 border-input bg-background px-3 text-base">
        {months.map((value) => <option key={value} value={value}>{formatMonth(value, language)}</option>)}
      </select>
    </label>
    <Button variant="outline" onClick={() => onPrint(chosen)}><FileText />{t('monthlyReport')}</Button>
  </section>;
}
