// The worker's own money: what came in from employers, what was spent, the savings goal, and the
// work calendar. All amounts are integer paise (rule 1). Spending never changes what an employer owes.
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import type { EntryDraft } from './diaryApi.ts';
import {
  expenseCategories, parsePaise, type Attendance, type DiaryData, type Entry, type ExpenseCategory,
} from './demoLedger.ts';

const live = (entry: Entry) => !entry.voided;
const isIncome = (entry: Entry) => entry.kind === 'payment' || entry.kind === 'advance';

/** Money received from employers, money spent, and what should be left in hand (may be negative). */
export function cashInHand(entries: Entry[], month?: string) {
  const inPeriod = (entry: Entry) => live(entry) && (!month || entry.day.startsWith(month));
  const received = entries.filter((entry) => inPeriod(entry) && isIncome(entry)).reduce((sum, entry) => sum + entry.amount, 0);
  const spent = entries.filter((entry) => inPeriod(entry) && entry.kind === 'expense').reduce((sum, entry) => sum + entry.amount, 0);
  return { received, spent, inHand: received - spent };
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
  const { received, spent, inHand } = cashInHand(entries, month);
  const saved = inHand;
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
      paid: data.entries.some((entry) => live(entry) && isIncome(entry) && entry.day === day && matches(entry)),
    };
  });
}

export type SpendFields = { amount: string; category: ExpenseCategory | ''; day: string };

/** Turns the spending form into a draft for the confirm screen. One new id per draft (rule 4). */
export function buildSpend(input: SpendFields & { today: string; voice: boolean; newId: () => string }): EntryDraft | 'invalid' {
  const amount = parsePaise(input.amount);
  const category = input.category || 'other';
  if (!amount || amount > 1_000_000_000 || !diaryDate(input.day, input.today)
    || !(expenseCategories as readonly string[]).includes(category)) return 'invalid';
  return {
    id: input.newId(), employerId: '', kind: 'expense', day: input.day, amount, category,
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
