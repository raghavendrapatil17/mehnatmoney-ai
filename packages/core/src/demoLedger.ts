export type Employer = {
  id: string; name: string; rate: number; opening: number; archived?: boolean;
  /** How often this employer is meant to pay; sets the legal payment deadline. Default: daily. */
  period?: 'day' | 'week' | 'month';
  /** Agreed cut per work day while an advance is repaid, in paise. */
  advanceCut?: number;
  /** The employer's 10-digit mobile number, for one-tap call and WhatsApp. */
  phone?: string;
};
/** 'income' is money added that did not come from an employer (savings, family, cash already in hand). */
/** 'borrow' and 'repay' are udhaar: money borrowed from a shop, moneylender, relative or friend, and paid back. */
export type EntryKind = 'work' | 'payment' | 'advance' | 'deduction' | 'statement' | 'expense' | 'income' | 'borrow' | 'repay';
/** What the worker spent money on. Spending has no employer and never changes what an employer owes. */
export const expenseCategories = ['food', 'groceries', 'travel', 'rent', 'family', 'phone', 'health', 'other'] as const;
export type ExpenseCategory = typeof expenseCategories[number];
export type VoicePreference = 'female' | 'male';
/** The worker's own details. No SMS check yet: the phone is stored as typed (10-digit Indian mobile). */
export type Profile = {
  name: string;
  phone: string;
  occupation: string;
  voice: VoicePreference;
  /** Monthly savings goal in paise; 0 means none. */
  goal: number;
  /** Minimum daily wage the worker entered from their state's notice, in paise; 0 means none. */
  minWage?: number;
};
export const emptyProfile: Profile = { name: '', phone: '', occupation: '', voice: 'female', goal: 0 };
/** What a mobile field should show while typing or pasting: digits only, a +91 or 0 in front removed, at most 10. */
export function typedPhone(text: string) {
  let digits = text.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length > 10 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** A name needs at least two letters (any script). */
export const validName = (name: string) => /\p{L}.*\p{L}/u.test(name.trim()) && !/\d{6,}/.test(name.replace(/[\s-]/g, ''));
export const occupations = ['construction', 'painter', 'domestic', 'driver', 'loader', 'farm', 'factory', 'otherWork'] as const;

/** A 10-digit Indian mobile number, with spaces, dashes or a +91/0 prefix removed; null if it is not one. */
export function cleanPhone(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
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
  /** Confirmed on the phone while offline; waiting to upload. */
  pending?: boolean;
  /** The server refused this upload; it waits on the phone for Retry, Edit or Discard. */
  failed?: boolean;
  /** For spending: what it was for. Spending entries have an empty employerId. */
  category?: ExpenseCategory;
  /** For udhaar (borrow and repay): who the money was borrowed from. These entries have an empty employerId. */
  party?: string;
  /** For udhaar taken: goods on credit (from a shop), not cash, so it does not add to money in hand. */
  goods?: boolean;
  /** For work entries: how the day was recorded, so it can be repeated ("Same as yesterday"). */
  work?: WorkDetails;
};
/** How a work day was paid. For piece or hourly pay, rate is the day's wage: units (in tenths) x unit rate. */
export type WorkDetails = {
  attendance: Attendance; rate: number; overtime: number;
  basis?: 'day' | 'piece' | 'hour'; units?: number; unitRate?: number;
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
  profile: Profile;
  /** Days with no work and why (not money; never changes a balance). */
  noWork?: NoWorkDay[];
  /** Only recent entries are loaded so far (balances and unpaid days are still complete). */
  partial?: boolean;
};

export const noWorkReasons = ['rain', 'festival', 'sick', 'none'] as const;
export type NoWorkReason = typeof noWorkReasons[number];
export type NoWorkDay = { day: string; reason: NoWorkReason };

export { todayInKolkata } from '../../../supabase/functions/_shared/diaryDates.ts';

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
    if (entry.employerId !== employer.id || entry.voided || entry.kind === 'statement' || entry.kind === 'income' || entry.kind === 'expense' || entry.kind === 'borrow' || entry.kind === 'repay') return total;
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
      work: { attendance: 'full', rate: SAMPLE_DAILY_RATE, overtime: 0 },
    })),
    { id: 'paid', employerId, kind: 'payment', day: month + '-26', amount: 1_600_000, sample: true },
    { id: 'stated', employerId, kind: 'statement', day: month + '-01', amount: 1_800_000, sample: true },
  ];
}

export const sampleMonth = '2026-10';
export const sampleEntries: Entry[] = sampleEntriesFor(sampleMonth, 'suresh');

/** Builds the same shape the database gives, for the tab-only demo. */
export function demoDiaryData(employers: Employer[], entries: Entry[], profile: Profile = emptyProfile): DiaryData {
  return {
    profile,
    employers,
    entries,
    balances: Object.fromEntries(employers.map((employer) => [employer.id, employerBalance(employer, entries)])),
    dues: employers.flatMap((employer) => workDues(employer, entries)).sort((a, b) => a.day.localeCompare(b.day)),
  };
}

export type MonthRow = {
  employerId: string;
  /** Days with paid work (full or half). */
  days: number;
  earned: number;
  /** Wage payments received in the month. */
  received: number;
  advances: number;
  deducted: number;
  /** Earned minus agreed deductions, as in the discrepancy check. */
  expected: number;
};

/** One month per employer and in total. All amounts are integer paise; nothing is rounded. */
export function monthSummary(entries: Entry[], employers: Employer[], month: string) {
  const empty = (employerId: string): MonthRow =>
    ({ employerId, days: 0, earned: 0, received: 0, advances: 0, deducted: 0, expected: 0 });
  const rows = employers.map((employer) => {
    const row = empty(employer.id);
    for (const entry of entries) {
      if (entry.employerId !== employer.id || entry.voided || !entry.day.startsWith(month)) continue;
      if (entry.kind === 'work') {
        row.earned += entry.amount;
        if (entry.amount > 0) row.days++;
      } else if (entry.kind === 'payment') row.received += entry.amount;
      else if (entry.kind === 'advance') row.advances += entry.amount;
      else if (entry.kind === 'deduction') row.deducted += entry.amount;
    }
    row.expected = row.earned - row.deducted;
    return row;
  }).filter((row) => row.days || row.earned || row.received || row.advances || row.deducted);
  const total = rows.reduce((sum, row) => ({
    ...sum, days: sum.days + row.days, earned: sum.earned + row.earned, received: sum.received + row.received,
    advances: sum.advances + row.advances, deducted: sum.deducted + row.deducted, expected: sum.expected + row.expected,
  }), empty('total'));
  return { rows, total };
}

/** The oldest work day that still has money due, for the overdue note. */
export function oldestUnpaid(dues: DueDay[], employerId: string) {
  return dues.filter((due) => due.employerId === employerId && due.due > 0)
    .reduce<DueDay | undefined>((oldest, due) => !oldest || due.day < oldest.day ? due : oldest, undefined);
}

/** Whole days from one YYYY-MM-DD to another (both India calendar dates). */
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);
}

/** Yesterday's work entries that can be repeated today, unless today already has work for that employer. */
export function repeatableYesterday(entries: Entry[], today: string, yesterday: string) {
  const workedToday = new Set(entries.filter((entry) => entry.kind === 'work' && !entry.voided && entry.day === today)
    .map((entry) => entry.employerId));
  return entries.filter((entry) => entry.kind === 'work' && !entry.voided && entry.day === yesterday
    && entry.work && !workedToday.has(entry.employerId));
}

/** The demo employers' names in each app language, so an English demo shows "Suresh", not "सुरेश". */
const sampleNames: Record<string, Record<'suresh' | 'ramesh', string>> = {
  en: { suresh: 'Suresh', ramesh: 'Ramesh' }, hi: { suresh: 'सुरेश', ramesh: 'रमेश' }, mr: { suresh: 'सुरेश', ramesh: 'रमेश' },
  kn: { suresh: 'ಸುರೇಶ್', ramesh: 'ರಮೇಶ್' }, ta: { suresh: 'சுரேஷ்', ramesh: 'ரமேஷ்' }, te: { suresh: 'సురేష్', ramesh: 'రమేష్' },
  bn: { suresh: 'সুরেশ', ramesh: 'রমেশ' },
};

/** Renames the two demo employers for the language; every other employer is left as the worker typed it. */
export function localizeSampleEmployers(employers: Employer[], language: string): Employer[] {
  const names = sampleNames[language] ?? sampleNames.hi;
  return employers.map((employer) => employer.id === 'suresh' || employer.id === 'ramesh' ? { ...employer, name: names[employer.id] } : employer);
}

/** The first day of recent history loaded first (120 days back from today). */
export function recentFrom(today: string, days = 120) {
  const date = new Date(today + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
