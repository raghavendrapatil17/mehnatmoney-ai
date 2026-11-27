export type Employer = { id: string; name: string; rate: number; opening: number; archived?: boolean };
export type EntryKind = 'work' | 'payment' | 'advance' | 'deduction' | 'statement';
export type Attendance = 'full' | 'half' | 'absent';
export type Entry = {
  id: string;
  employerId: string;
  kind: EntryKind;
  day: string;
  amount: number;
  voided?: boolean;
  sample?: boolean;
  commandId?: string | null;
};

export type Balance = { pending: number; advance: number };
export type DueDay = { workLogId: string; employerId: string; day: string; earned: number; due: number };
export type DiaryData = {
  employers: Employer[];
  entries: Entry[];
  /** Pending and advance held per employer id. */
  balances: Record<string, Balance>;
  /** Unpaid amount per work day, oldest first. */
  dues: DueDay[];
};

export { todayInKolkata } from '../../supabase/functions/_shared/diaryDates.ts';

export function parsePaise(raw: string): number | null {
  const normalized = raw.trim().replace(/[०-९]/g, (digit) =>
    String(digit.charCodeAt(0) - '०'.charCodeAt(0)));
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function workAmount(rate: number, attendance: Attendance, overtime: number) {
  if (attendance === 'absent') return 0;
  return (attendance === 'half' ? Math.floor(rate / 2) : rate) + overtime;
}

export function employerBalance(employer: Employer, entries: Entry[]): Balance {
  const balance = entries.reduce((total, entry) => {
    if (entry.employerId !== employer.id || entry.voided || entry.kind === 'statement') return total;
    return total + (entry.kind === 'work' ? entry.amount : -entry.amount);
  }, employer.opening);
  return { pending: Math.max(balance, 0), advance: Math.max(-balance, 0) };
}

/**
 * Unpaid amount per work day. Mirrors the work_log_dues view: payments and deductions clear the
 * opening balance first, then the oldest days. Used for the tab-only demo.
 */
export function workDues(employer: Employer, entries: Entry[]): DueDay[] {
  const active = entries.filter((entry) => entry.employerId === employer.id && !entry.voided);
  const cleared = active.reduce((sum, entry) =>
    sum + (entry.kind === 'payment' || entry.kind === 'advance' || entry.kind === 'deduction' ? entry.amount : 0), 0)
    - employer.opening;
  let earlier = 0;
  return active.filter((entry) => entry.kind === 'work')
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.day.localeCompare(b.entry.day) || a.index - b.index)
    .map(({ entry }) => {
      const due = entry.amount - Math.min(entry.amount, Math.max(cleared - earlier, 0));
      earlier += entry.amount;
      return { workLogId: entry.id, employerId: employer.id, day: entry.day, earned: entry.amount, due };
    });
}

/** The latest confirmed command, if it can still be undone. Sample rows are never undone. */
export function lastUndoable(entries: Entry[]) {
  const last = entries.findLast((entry) => !entry.sample && entry.commandId);
  return last && !last.voided ? last : undefined;
}

export function periodSummary(entries: Entry[], month: string, employerId?: string) {
  const matching = entries.filter((entry) => !entry.voided && entry.day.startsWith(month)
    && (!employerId || entry.employerId === employerId));
  const earned = matching.reduce((sum, entry) => sum + (entry.kind === 'work' ? entry.amount : 0), 0);
  const deducted = matching.reduce((sum, entry) => sum + (entry.kind === 'deduction' ? entry.amount : 0), 0);
  const stated = matching.findLast((entry) => entry.kind === 'statement')?.amount ?? null;
  return { earned, expected: earned - deducted, stated, days: matching.filter((entry) =>
    entry.kind === 'work' && entry.amount > 0).length };
}

export const sampleEmployers: Employer[] = [
  { id: 'suresh', name: 'सुरेश', rate: 80_000, opening: 0 },
  { id: 'ramesh', name: 'रमेश', rate: 80_000, opening: 0 },
];
export const SAMPLE_DAILY_RATE = 80_000;

/** PRD demo data: 25 days at ₹800, ₹16,000 paid, employer statement ₹18,000, all in one month. */
export function sampleEntriesFor(month: string, employerId: string): Entry[] {
  return [
    ...Array.from({ length: 25 }, (_, index): Entry => ({
      id: 'work-' + index,
      employerId,
      kind: 'work',
      day: month + '-' + String(index + 1).padStart(2, '0'),
      amount: SAMPLE_DAILY_RATE,
      sample: true,
    })),
    { id: 'paid', employerId, kind: 'payment', day: month + '-26', amount: 1_600_000, sample: true },
    { id: 'stated', employerId, kind: 'statement', day: month + '-01', amount: 1_800_000, sample: true },
  ];
}

export const sampleMonth = '2026-10';
export const sampleEntries: Entry[] = sampleEntriesFor(sampleMonth, 'suresh');

/** Builds the same shape the database gives, for the tab-only demo. */
export function demoDiaryData(employers: Employer[], entries: Entry[]): DiaryData {
  return {
    employers,
    entries,
    balances: Object.fromEntries(employers.map((employer) => [employer.id, employerBalance(employer, entries)])),
    dues: employers.flatMap((employer) => workDues(employer, entries)).sort((a, b) => a.day.localeCompare(b.day)),
  };
}
