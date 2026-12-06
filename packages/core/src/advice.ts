// Insights worked out from the worker's own records (items 6-9 and 17), the letter to an employer (item 12),
// answers about wage rights (item 10) and the scheme check (item 11). All money is integer paise (rule 1);
// every sentence is a fixed, checked template (rule 9) — nothing here is written by an AI.
import { daysBetween, type Balance, type DiaryData, type Employer, type Entry, type ExpenseCategory, type Profile } from './demoLedger.ts';
import { formatDay } from './dates.ts';
import { formatMoney, type Language } from './format.ts';
import { t } from './i18n.ts';
import { bold } from './share.ts';
import { lawDueDate } from './wages.ts';

const live = (entry: Entry) => !entry.voided;
const paidWork = (entry: Entry) => live(entry) && entry.kind === 'work' && entry.amount > 0;

function shiftDay(day: string, delta: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

// ---------- 6. Unusual change in the daily wage ----------

/** The average day's wage in the last 30 days against the 60 days before; reported when it moved by 5% and ₹50 or more. */
export function wageChange(data: DiaryData, employer: Employer, today: string) {
  const recentFrom = shiftDay(today, -29);
  const olderFrom = shiftDay(today, -89);
  const days = data.entries.filter((entry) => paidWork(entry) && entry.employerId === employer.id && entry.work?.attendance === 'full');
  const recent = days.filter((entry) => entry.day >= recentFrom && entry.day <= today);
  const older = days.filter((entry) => entry.day >= olderFrom && entry.day < recentFrom);
  if (recent.length < 3 || older.length < 3) return null;
  const average = (list: Entry[]) => Math.round(list.reduce((sum, entry) => sum + entry.amount, 0) / list.length);
  const now = average(recent);
  const before = average(older);
  const change = now - before;
  if (Math.abs(change) < 5000 || Math.abs(change) * 20 < before) return null;
  return { employer, before, now, change };
}

// ---------- 7. How late an employer usually pays ----------

/**
 * For each work day that has been paid, the days from the work to the payment that cleared it (payments and agreed
 * deductions clear the oldest days first, as in the database). The average over the last 20 cleared days.
 */
export function paymentDelay(data: DiaryData, employer: Employer) {
  const mine = data.entries.filter((entry) => live(entry) && entry.employerId === employer.id);
  const work = mine.filter((entry) => entry.kind === 'work').sort((a, b) => a.day.localeCompare(b.day));
  const credits = mine.filter((entry) => entry.kind === 'payment' || entry.kind === 'advance' || entry.kind === 'deduction')
    .sort((a, b) => a.day.localeCompare(b.day));
  let owed = employer.opening;
  let paid = 0;
  let next = 0;
  const delays: number[] = [];
  for (const day of work) {
    owed += day.amount;
    while (next < credits.length && paid < owed) paid += credits[next++].amount;
    if (paid >= owed && next > 0 && day.amount > 0) delays.push(Math.max(0, daysBetween(day.day, credits[next - 1].day)));
  }
  const last = delays.slice(-20);
  if (last.length < 3) return null;
  return { employer, days: Math.round(last.reduce((sum, value) => sum + value, 0) / last.length), count: last.length };
}

// ---------- 8. This month's likely earnings ----------

/** Earned so far this month scaled to the whole month (after a week), else the average of the last three months. */
export function monthEstimate(data: DiaryData, today: string) {
  const month = today.slice(0, 7);
  const [year, monthNumber] = month.split('-').map(Number);
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const elapsed = Number(today.slice(8, 10));
  const earnedIn = (prefix: string) => data.entries.filter((entry) => paidWork(entry) && entry.day.startsWith(prefix))
    .reduce((sum, entry) => sum + entry.amount, 0);
  const soFar = earnedIn(month);
  if (elapsed >= 7 && soFar > 0) return { soFar, estimate: Math.floor(soFar * length / elapsed), basis: 'pace' as const };
  const previous = [1, 2, 3].map((back) => {
    const date = new Date(Date.UTC(year, monthNumber - 1 - back, 1));
    return earnedIn(date.toISOString().slice(0, 7));
  }).filter((value) => value > 0);
  if (!previous.length) return null;
  return { soFar, estimate: Math.round(previous.reduce((sum, value) => sum + value, 0) / previous.length), basis: 'history' as const };
}

// ---------- 9. Where the money goes ----------

/** The biggest spending category this month, when it is 30% or more of spending of at least ₹500. */
export function spendingTip(entries: Entry[], month: string) {
  const totals = new Map<ExpenseCategory, number>();
  for (const entry of entries) {
    if (!live(entry) || entry.kind !== 'expense' || !entry.day.startsWith(month)) continue;
    totals.set(entry.category ?? 'other', (totals.get(entry.category ?? 'other') ?? 0) + entry.amount);
  }
  const total = [...totals.values()].reduce((sum, value) => sum + value, 0);
  const [category, amount] = [...totals].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!category || total < 50000) return null;
  const percent = Math.floor(amount! * 100 / total);
  return percent >= 30 ? { category, amount: amount!, percent, total } : null;
}

/** Everything worth telling the worker today, in order of importance, as fixed sentences. */
export function insights(data: DiaryData, today: string, language: Language) {
  const money = (paise: number) => formatMoney(paise, language);
  const lines: { key: string; text: string; tone: 'red' | 'marigold' | 'green' }[] = [];
  for (const employer of data.employers.filter((item) => !item.archived)) {
    const change = wageChange(data, employer, today);
    if (change) lines.push({ key: 'change-' + employer.id, tone: change.change < 0 ? 'red' : 'green', text: t(change.change < 0 ? 'insightWageDown' : 'insightWageUp',
      { employer: employer.name, amount: money(Math.abs(change.change)), before: money(change.before), now: money(change.now) }) });
    const delay = paymentDelay(data, employer);
    if (delay && delay.days >= 7) lines.push({ key: 'delay-' + employer.id, tone: 'marigold', text: t('insightLate', { employer: employer.name, days: delay.days }) });
  }
  const estimate = monthEstimate(data, today);
  if (estimate) lines.push({ key: 'estimate', tone: 'green', text: t(estimate.basis === 'pace' ? 'insightEstimate' : 'insightEstimateHistory',
    { estimate: money(estimate.estimate), soFar: money(estimate.soFar) }) });
  const tip = spendingTip(data.entries, today.slice(0, 7));
  if (tip) lines.push({ key: 'spend', tone: 'marigold', text: t('insightSpending', { category: t('cat_' + tip.category), percent: tip.percent, amount: money(tip.amount) }) });
  return lines;
}

// ---------- 17. Advance repaid ----------

/** True when this save took an employer's advance from something to nothing. */
export const advanceCleared = (before: Balance | undefined, after: Balance | undefined) =>
  Boolean(before && before.advance > 0 && after && after.advance === 0);

/** The saved reply, with the "advance repaid" moment added when this save cleared it. */
export function withAdvanceCleared(reply: string | undefined, employerName: string, before: Balance | undefined, after: Balance | undefined) {
  if (!advanceCleared(before, after)) return reply;
  return [reply, t('advanceCleared', { employer: employerName })].filter(Boolean).join(' ');
}

// ---------- 12. A polite letter to an employer ----------

/**
 * The letter, from the worker's own records: unpaid days, the total, the legal due date, and a fair request.
 * `forWhatsApp` puts the key values in WhatsApp bold; the on-screen, copied and printed letter stays plain.
 */
export function employerLetter(data: DiaryData, employer: Employer, profile: Profile, language: Language, today: string, forWhatsApp = false) {
  const strong = (value: string | number) => forWhatsApp ? bold(value) : String(value);
  const money = (paise: number) => formatMoney(paise, language);
  const day = (value: string) => formatDay(value, language, '0001-01-01');
  const unpaid = data.dues.filter((due) => due.employerId === employer.id && due.due > 0).sort((a, b) => a.day.localeCompare(b.day));
  const owed = data.balances[employer.id]?.pending ?? 0;
  if (!unpaid.length || owed <= 0) return null;
  const from = unpaid[0].day;
  const to = unpaid[unpaid.length - 1].day;
  const dueBy = lawDueDate(from, employer.period ?? 'day');
  const lines = [
    t('letterGreeting', { employer: employer.name }),
    t('letterBody', { from: day(from), to: day(to), days: strong(unpaid.length), amount: strong(money(owed)) }),
    daysBetween(dueBy, today) > 0 ? t('letterLaw', { dueBy: day(dueBy) }) : '',
    t('letterRequest', { payBy: strong(day(shiftDay(today, 7))) }),
    t('letterClose'),
    [profile.name, profile.phone && '+91 ' + profile.phone].filter(Boolean).join(', ') || t('yourWorker'),
  ];
  return lines.filter(Boolean).join('\n\n');
}

// ---------- 10. Wage rights, answered from checked text ----------

export const rightsTopics = ['overtime', 'deadline', 'deductions', 'minimum', 'equal', 'complaint'] as const;
export type RightsTopic = typeof rightsTopics[number];

/**
 * National helplines, free to call from any phone. Fixed numbers, never written by the AI. Each has a label
 * `help_<id>` in every language.
 */
export const helplines = [
  { id: 'eshram', number: '14434' },
  { id: 'legal', number: '15100' },
  { id: 'women', number: '181' },
  { id: 'child', number: '1098' },
  { id: 'health', number: '14555' },
  { id: 'emergency', number: '112' },
] as const;

// ---------- 11. Which schemes may fit ----------

export type SchemeAnswers = { age: number; construction90: boolean; income15k: boolean; epfoEsic: boolean; taxPayer: boolean };

/** Schemes the answers point to (to be confirmed at the office). Ayushman Bharat depends on family lists, so it is always "check". */
export function schemeMatches(answers: SchemeAnswers) {
  const { age, construction90, income15k, epfoEsic, taxPayer } = answers;
  const matches: { key: 'eshram' | 'bocw' | 'pmsym' | 'pmjay'; status: 'likely' | 'check' }[] = [];
  if (age >= 16 && age <= 59 && !epfoEsic && !taxPayer) matches.push({ key: 'eshram', status: 'likely' });
  if (age >= 18 && age <= 60 && construction90) matches.push({ key: 'bocw', status: 'likely' });
  if (age >= 18 && age <= 40 && income15k && !epfoEsic && !taxPayer) matches.push({ key: 'pmsym', status: 'likely' });
  matches.push({ key: 'pmjay', status: 'check' });
  return matches;
}
