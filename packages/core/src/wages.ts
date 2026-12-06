// Wage rules beyond a plain daily rate: piece and hourly pay, overtime at double rate, advance repayment,
// and the payment deadlines of the Code on Wages, 2019 (section 17). All money is integer paise (rule 1).
import type { DiaryData, DueDay, Employer } from './demoLedger.ts';
import { daysBetween } from './demoLedger.ts';

export type PayBasis = 'day' | 'piece' | 'hour';
export type WagePeriod = 'day' | 'week' | 'month';
export const payBases: PayBasis[] = ['day', 'piece', 'hour'];
export const wagePeriods: WagePeriod[] = ['day', 'week', 'month'];

/** "12", "7.5" → tenths (120, 75), without floating point. Pieces must be whole. Null if not a valid count. */
export function parseUnits(raw: string, basis: PayBasis): number | null {
  const normalized = raw.trim().replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/[೦-೯]/g, (digit) => String(digit.charCodeAt(0) - 0xCE6))
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x9E6))
    .replace(/[௦-௯]/g, (digit) => String(digit.charCodeAt(0) - 0xBE6))
    .replace(/[౦-౯]/g, (digit) => String(digit.charCodeAt(0) - 0xC66));
  const match = /^(\d{1,5})(?:\.(\d))?$/.exec(normalized);
  if (!match) return null;
  const tenths = Number(match[1]) * 10 + Number(match[2] ?? 0);
  if (tenths < 1 || tenths > 1_000_000 || (basis === 'piece' && tenths % 10 !== 0) || (basis === 'hour' && tenths > 240)) return null;
  return tenths;
}

/** Units (in tenths) times the rate per unit, rounded down to whole paise, as the database checks. */
export function unitWage(unitRate: number, unitsX10: number) {
  return Math.floor(unitRate * unitsX10 / 10);
}

/** Overtime at twice the ordinary rate (Code on Wages, section 14), on an 8-hour day. Hours in tenths. */
export function overtimePay(dailyRate: number, hoursX10: number) {
  return Math.floor(dailyRate * 2 * hoursX10 / 80);
}

/** How much advance is left, and how many more work days at the agreed daily cut. */
export function advancePlan(advanceHeld: number, cut?: number | null) {
  if (advanceHeld <= 0 || !cut) return null;
  return { left: advanceHeld, cut, days: Math.ceil(advanceHeld / cut) };
}

function shiftDay(day: string, delta: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/**
 * The last day the law allows for paying wages earned on `day` (Code on Wages, 2019, section 17):
 * daily wages at the end of the shift; weekly wages on the last working day of the week (taken as
 * Saturday, with Sunday as the weekly holiday); monthly wages by the 7th of the next month.
 */
export function lawDueDate(day: string, period: WagePeriod) {
  if (period === 'day') return day;
  if (period === 'week') {
    const weekday = new Date(day + 'T00:00:00Z').getUTCDay(); // 0 = Sunday
    return shiftDay(day, weekday === 0 ? 6 : 6 - weekday);
  }
  const [year, month] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month, 7)).toISOString().slice(0, 10);
}

export type LateDue = DueDay & { dueBy: string; late: number };

/** Unpaid work days past their legal deadline, oldest first, for one employer. */
export function lateDues(data: DiaryData, employer: Employer, today: string): LateDue[] {
  return data.dues.filter((due) => due.employerId === employer.id && due.due > 0)
    .map((due) => {
      const dueBy = lawDueDate(due.day, employer.period ?? 'day');
      return { ...due, dueBy, late: daysBetween(dueBy, today) };
    })
    .filter((due) => due.late > 0)
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** The total unpaid past the legal deadline, and the longest delay, for one employer. */
export function lateSummary(data: DiaryData, employer: Employer, today: string) {
  const late = lateDues(data, employer, today);
  return { amount: late.reduce((sum, due) => sum + due.due, 0), days: late[0]?.late ?? 0, count: late.length };
}

/**
 * Pay-day reminders: for employers paid weekly or monthly, the next legal pay date that is today or later, and what
 * is unpaid by then. Daily-paid employers are covered by the unpaid-wages alert instead. Soonest first.
 */
export function upcomingPayDays(data: DiaryData, today: string) {
  const out: { employer: Employer; dueBy: string; amount: number; days: number }[] = [];
  for (const employer of data.employers) {
    const period = employer.period ?? 'day';
    if (employer.archived || period === 'day') continue;
    const due = data.dues.filter((item) => item.employerId === employer.id && item.due > 0)
      .map((item) => ({ ...item, dueBy: lawDueDate(item.day, period) }))
      .filter((item) => item.dueBy >= today);
    if (!due.length) continue;
    const dueBy = due.map((item) => item.dueBy).sort()[0];
    const owed = due.filter((item) => item.dueBy === dueBy);
    out.push({ employer, dueBy, amount: owed.reduce((sum, item) => sum + item.due, 0), days: owed.length });
  }
  return out.sort((a, b) => a.dueBy.localeCompare(b.dueBy));
}

/** The national floor wage, ₹178 a day (notified in 2019). States must not fix minimum wages below it. */
export const NATIONAL_FLOOR_WAGE = 17_800;

/**
 * A warning when a full day's rate is below the minimum wage the worker entered (from their state's notice), or
 * below the national floor wage when they have not entered one. Null when the rate is fine or unknown.
 */
export function minWageWarning(dailyRate: number, workerMinimum?: number) {
  if (!dailyRate) return null;
  if (workerMinimum && dailyRate < workerMinimum) return { kind: 'below' as const, minimum: workerMinimum };
  if (dailyRate < NATIONAL_FLOOR_WAGE) return { kind: 'floor' as const, minimum: NATIONAL_FLOOR_WAGE };
  return null;
}

export type PayPattern = {
  /** Work days fully paid, counted to decide whether there is enough to say anything. */
  paidDays: number;
  /** Typical days between the work and the pay, weighted by money (0 = same day or paid ahead). */
  usualDelay: number;
  /** Share of the money paid that came by the legal deadline, a whole percent rounded down. */
  onTimePercent: number;
  /** Share of everything earned that has been paid (or cut), a whole percent rounded down, at most 100. */
  paidPercent: number;
};

/**
 * How an employer pays, from the worker's own records only: each payment, advance or cut settles the oldest unpaid
 * work first (as the unpaid-days view does). Information only; null until 3 work days are fully paid.
 * Amounts are integer paise; the results are days and whole percents.
 */
export function payPattern(data: DiaryData, employer: Employer): PayPattern | null {
  const mine = data.entries.filter((entry) => !entry.voided && !entry.sample && entry.employerId === employer.id);
  const work = mine.filter((entry) => entry.kind === 'work' && entry.amount > 0).sort((a, b) => a.day.localeCompare(b.day));
  const credits = mine.filter((entry) => entry.kind === 'payment' || entry.kind === 'advance' || entry.kind === 'deduction')
    .sort((a, b) => a.day.localeCompare(b.day));
  // The opening balance: owed from before the diary (settled first, never timed), or an advance already held.
  let openingOwed = Math.max(employer.opening, 0);
  let ahead = Math.max(-employer.opening, 0);
  const debts = work.map((entry) => ({ day: entry.day, left: entry.amount }));
  let next = 0; // the oldest debt not yet fully settled
  let weighted = 0; // paise × days
  let settled = 0;
  let onTime = 0;
  let paidDays = 0;
  const period = employer.period ?? 'day';
  const settle = (debt: { day: string; left: number }, amount: number, payDay: string) => {
    debt.left -= amount;
    const delay = Math.max(daysBetween(debt.day, payDay), 0);
    weighted += amount * delay;
    settled += amount;
    if (payDay <= lawDueDate(debt.day, period)) onTime += amount;
    if (debt.left === 0) paidDays += 1;
  };
  // Work earned before or on a payment's day can be settled by it; later work first uses any money paid ahead.
  let creditIndex = 0;
  for (const debt of debts) {
    while (creditIndex < credits.length && credits[creditIndex].day < debt.day) {
      ahead += applyCredit(credits[creditIndex].amount, credits[creditIndex].day);
      creditIndex += 1;
    }
    if (ahead > 0) {
      const used = Math.min(ahead, debt.left);
      ahead -= used;
      settle(debt, used, debt.day);
    }
  }
  while (creditIndex < credits.length) {
    ahead += applyCredit(credits[creditIndex].amount, credits[creditIndex].day);
    creditIndex += 1;
  }
  /** Pays the opening balance, then the oldest unpaid work up to `payDay`; returns what is left over (paid ahead). */
  function applyCredit(amount: number, payDay: string) {
    let left = amount;
    const toOpening = Math.min(openingOwed, left);
    openingOwed -= toOpening;
    left -= toOpening;
    while (left > 0 && next < debts.length && debts[next].day <= payDay) {
      const debt = debts[next];
      if (debt.left === 0) { next += 1; continue; }
      const used = Math.min(left, debt.left);
      left -= used;
      settle(debt, used, payDay);
      if (debt.left === 0) next += 1;
    }
    return left;
  }
  if (paidDays < 3 || settled === 0) return null;
  const earned = work.reduce((sum, entry) => sum + entry.amount, 0);
  return {
    paidDays,
    usualDelay: Math.round(weighted / settled),
    onTimePercent: Math.floor(onTime * 100 / settled),
    paidPercent: Math.min(100, Math.floor(settled * 100 / earned)),
  };
}
