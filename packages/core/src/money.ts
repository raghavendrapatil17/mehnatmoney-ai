// The worker's own money: what came in from employers, what was spent, the savings goal, and the
// work calendar. All amounts are integer paise (rule 1). Spending never changes what an employer owes.
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import type { EntryDraft } from './diaryApi.ts';
import {
  expenseCategories, parsePaise, type Attendance, type NoWorkReason, type DiaryData, type Entry, type ExpenseCategory,
} from './demoLedger.ts';
import { formatMoney, type Language } from './format.ts';
import { t } from './i18n.ts';

const live = (entry: Entry) => !entry.voided;
// Money in: paid by an employer (wages, advances) or added by the worker (savings, family, cash already in hand).
const isIncome = (entry: Entry) => entry.kind === 'payment' || entry.kind === 'advance' || entry.kind === 'income';

/**
 * Money received from employers, money spent, and what should be left in hand (may be negative). Udhaar borrowed is
 * cash in hand too, and paying it back takes cash out, but neither is income or spending.
 */
export function cashInHand(entries: Entry[], month?: string) {
  const inPeriod = (entry: Entry) => live(entry) && (!month || entry.day.startsWith(month));
  const total = (test: (entry: Entry) => boolean) => entries.filter((entry) => inPeriod(entry) && test(entry)).reduce((sum, entry) => sum + entry.amount, 0);
  const received = total(isIncome);
  const spent = total((entry) => entry.kind === 'expense');
  // Goods taken on credit were never cash in hand; paying the shop back is.
  const loans = total((entry) => entry.kind === 'borrow' && !entry.goods) - total((entry) => entry.kind === 'repay');
  return { received, spent, inHand: received - spent + loans };
}

/** Spending in one month, largest category first. */
export function spendingSummary(entries: Entry[], month: string) {
  const totals = new Map<ExpenseCategory, number>();
  for (const entry of entries) {
    if (!live(entry) || entry.kind !== 'expense' || !entry.day.startsWith(month)) continue;
    const category = entry.category ?? 'other';
    totals.set(category, (totals.get(category) ?? 0) + entry.amount);
  }
  const byCategory = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { total: byCategory.reduce((sum, [, amount]) => sum + amount, 0), byCategory };
}

/** This month's savings: received minus spent, against the goal. Percent is a whole number from 0 to 100. */
export function savingsProgress(entries: Entry[], month: string, goal: number) {
  const { received, spent } = cashInHand(entries, month);
  // Borrowed money is not savings.
  const saved = received - spent;
  const percent = goal > 0 ? Math.min(100, Math.floor(Math.max(saved, 0) * 100 / goal)) : 0;
  return { received, spent, saved, goal, percent, reached: goal > 0 && saved >= goal, left: Math.max(goal - saved, 0) };
}

export type CalendarDay = {
  day: string;
  /** The best attendance recorded that day across employers, or null if nothing was recorded. */
  attendance: Attendance | null;
  /** Some wages for this day are still unpaid. */
  unpaid: boolean;
  /** Money was received this day. */
  paid: boolean;
  earned: number;
  /** Marked as a day with no work, and why. */
  noWork: NoWorkReason | null;
};

/** One entry per day of the month (YYYY-MM), for the work calendar. */
export function workCalendar(data: DiaryData, month: string, employerId?: string): CalendarDay[] {
  const [year, monthNumber] = month.split('-').map(Number);
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const rank: Record<Attendance, number> = { full: 3, half: 2, absent: 1 };
  const matches = (entry: { employerId: string }) => !employerId || entry.employerId === employerId;
  return Array.from({ length }, (_, index) => {
    const day = `${month}-${String(index + 1).padStart(2, '0')}`;
    const work = data.entries.filter((entry) => live(entry) && entry.kind === 'work' && entry.day === day && matches(entry));
    const attendance = work.reduce<Attendance | null>((best, entry) => {
      const current = entry.work?.attendance ?? (entry.amount > 0 ? 'full' : 'absent');
      return !best || rank[current] > rank[best] ? current : best;
    }, null);
    return {
      day, attendance,
      earned: work.reduce((sum, entry) => sum + entry.amount, 0),
      unpaid: data.dues.some((due) => due.day === day && due.due > 0 && matches(due)),
      // Only money from employers marks a paid day; money the worker added is not a wage.
      paid: data.entries.some((entry) => live(entry) && (entry.kind === 'payment' || entry.kind === 'advance') && entry.day === day && matches(entry)),
      noWork: data.noWork?.find((item) => item.day === day)?.reason ?? null,
    };
  });
}

/** `income`: money added (savings, family, cash in hand) instead of spending; then only 'family' or 'other' apply. */
export type SpendFields = { amount: string; category: ExpenseCategory | ''; day: string; income?: boolean };

/** Turns the spending form into a draft for the confirm screen. One new id per draft (rule 4). */
export function buildSpend(input: SpendFields & { today: string; voice: boolean; newId: () => string }): EntryDraft | 'invalid' {
  const amount = parsePaise(input.amount);
  const category = input.category || 'other';
  if (!amount || amount > 1_000_000_000 || !diaryDate(input.day, input.today)
    || !(expenseCategories as readonly string[]).includes(category)
    || (input.income && category !== 'family' && category !== 'other')) return 'invalid';
  return {
    id: input.newId(), employerId: '', kind: input.income ? 'income' : 'expense', day: input.day, amount, category,
    source: input.voice ? 'voice' : 'tap',
  };
}

/** A few labelled sample purchases for the tab-only demo, in the sample month. */
export function sampleSpending(month: string): Entry[] {
  const rows: [string, ExpenseCategory, number][] = [
    ['03', 'groceries', 120_000], ['05', 'food', 6_000], ['10', 'travel', 30_000], ['15', 'rent', 300_000],
    ['18', 'phone', 23_900], ['26', 'family', 200_000], ['27', 'groceries', 85_000],
  ];
  return rows.map(([date, category, amount], index) => ({
    id: 'spend-' + index, employerId: '', kind: 'expense', day: `${month}-${date}`, amount, category, sample: true,
  }));
}

/**
 * "Why is this pending?": the parts behind one employer's balance, from live records, the same sum the database
 * view uses: opening + work earned − wages paid − advances − cuts. Integer paise (rule 1).
 */
export function balanceBreakdown(data: DiaryData, employerId: string) {
  const employer = data.employers.find((item) => item.id === employerId);
  const live = data.entries.filter((entry) => entry.employerId === employerId && !entry.voided);
  const sum = (kind: Entry['kind']) => live.filter((entry) => entry.kind === kind).reduce((total, entry) => total + entry.amount, 0);
  const count = (kind: Entry['kind']) => live.filter((entry) => entry.kind === kind && entry.amount > 0).length;
  const opening = employer?.opening ?? 0;
  const earned = sum('work');
  const paid = sum('payment');
  const advances = sum('advance');
  const deducted = sum('deduction');
  const balance = opening + earned - paid - advances - deducted;
  return {
    opening, earned, workDays: count('work'), paid, payments: count('payment'), advances, advanceCount: count('advance'),
    deducted, deductions: count('deduction'), balance, pending: Math.max(balance, 0), advanceHeld: Math.max(-balance, 0),
  };
}

export type HistoryFilter = { employerId?: string; kind?: Entry['kind'] | ''; from?: string; to?: string; text?: string; showCancelled?: boolean };

/** Searchable history: entries matching every filter, newest first. Text matches an employer's name or an amount in rupees. */
export function filterHistory(data: DiaryData, filter: HistoryFilter) {
  const names = new Map(data.employers.map((employer) => [employer.id, employer.name.toLowerCase()]));
  const text = filter.text?.trim().toLowerCase().replace(/[₹,\s]/g, '') ?? '';
  const entries = data.entries.filter((entry) => {
    if (entry.voided && !filter.showCancelled) return false;
    if (filter.employerId && entry.employerId !== filter.employerId) return false;
    if (filter.kind && entry.kind !== filter.kind) return false;
    if (filter.from && entry.day < filter.from) return false;
    if (filter.to && entry.day > filter.to) return false;
    if (text) {
      const rupees = String(Math.floor(entry.amount / 100));
      const who = (entry.party ?? names.get(entry.employerId) ?? '').toLowerCase().replace(/\s/g, '');
      if (!who.includes(text) && !rupees.includes(text)) return false;
    }
    return true;
  }).sort((a, b) => b.day.localeCompare(a.day));
  return { entries, total: entries.filter((entry) => !entry.voided).reduce((sum, entry) => sum + entry.amount, 0) };
}

/**
 * "Hear my diary": one short spoken summary for workers who cannot read well: money in hand, what employers owe,
 * and whether today is recorded. Fixed sentences (rule 9).
 */
export function diaryReadout(data: DiaryData, today: string, language: Language) {
  const money = (paise: number) => formatMoney(paise, language);
  const cash = cashInHand(data.entries);
  const owing = data.employers.filter((employer) => !employer.archived && (data.balances[employer.id]?.pending ?? 0) > 0)
    .sort((a, b) => data.balances[b.id].pending - data.balances[a.id].pending);
  const total = owing.reduce((sum, employer) => sum + data.balances[employer.id].pending, 0);
  const pendingLine = owing.length
    ? t('readoutPending', { total: money(total), count: owing.length, top: owing[0].name, topAmount: money(data.balances[owing[0].id].pending) })
    : t('nothingPending') + '.';
  const workedToday = data.entries.filter((entry) => !entry.voided && entry.kind === 'work' && entry.day === today)
    .map((entry) => data.employers.find((employer) => employer.id === entry.employerId)?.name).filter(Boolean);
  const todayLine = workedToday.length ? t('readoutToday', { names: [...new Set(workedToday)].join(', ') })
    : data.noWork?.some((item) => item.day === today) ? t('noWorkSaved') : t('readoutNotToday');
  return t('hearDiaryText', { inHand: (cash.inHand < 0 ? '−' : '') + money(Math.abs(cash.inHand)), pendingLine, todayLine });
}
