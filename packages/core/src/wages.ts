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
