// Shared entry rules: turning form or voice fields into a draft, and the facts shown and read aloud
// before Confirm (R6). Money is parsed once into integer paise (rule 1).
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import { formatDay } from './dates.ts';
import type { EntryDraft } from './diaryApi.ts';
import { parsePaise, workAmount, type Attendance, type Employer, type Entry, type EntryKind } from './demoLedger.ts';
import { formatMoney, formatMonth, type Language } from './format.ts';
import { t } from './i18n.ts';
import { dailyRateForEntry, type EntryFormKind } from './voiceEntry.ts';
import { parseUnits, unitWage, type PayBasis } from './wages.ts';
/** The facts shown, and read aloud, before Confirm (R6). */
export function draftFacts(draft: EntryDraft, employerName: string, language: Language): [string, string][] {
  const combined = draft.paymentAmount !== undefined;
  const items: [string, string][] = [
    [t('employer'), employerName], [t('type'), t(combined ? 'workAndPayment' : draft.kind)],
    draft.kind === 'statement' ? [t('period'), formatMonth(draft.day.slice(0, 7), language)] : [t('date'), formatDay(draft.day, language)],
    [t(combined ? 'earnedAmount' : 'entryTotal'), formatMoney(draft.amount, language)],
  ];
  if (draft.work?.basis && draft.work.basis !== 'day' && draft.work.units && draft.work.unitRate) {
    items.push([t('payBasis'), t(draft.work.basis === 'piece' ? 'pieceSummary' : 'hourSummary', {
      units: formatUnits(draft.work.units), rate: formatMoney(draft.work.unitRate, language) })]);
  } else if (draft.work) items.push([t('attendance'), t(draft.work.attendance)]);
  if (combined) items.push([t('paidAmount'), formatMoney(draft.paymentAmount!, language)]);
  return items;
}

export type DraftFields = {
  employerId: string; kind: EntryFormKind; day: string; month: string; attendance: Attendance | '';
  amount: string; overtime: string; payment: string;
  /** Piece or hourly pay: `amount` is then the rate per unit and `units` how many. */
  basis?: PayBasis; units?: string;
};

/**
 * Turns form fields into a draft for the confirm screen, or says why it cannot.
 * Money is parsed once into integer paise. One new id per draft: the idempotency key for save_entry.
 */
export function buildDraft(input: DraftFields & { entries: Entry[]; employers: Employer[]; today: string; voice: boolean; newId: () => string }):
  EntryDraft | 'invalid' | 'duplicate' {
  const { employerId, kind, day, month, attendance, amount, overtime, payment, entries, employers, today, voice } = input;
  const basis = input.basis ?? 'day';
  const employer = employers.find((item) => item.id === employerId);
  const includesWork = kind === 'work' || kind === 'workAndPayment';
  const includesPayment = kind === 'workAndPayment';
  const date = kind === 'statement' ? month + '-01' : day;
  if (!employer || !date || !diaryDate(date, today)) return 'invalid';
  if (includesWork && entries.some((item) => item.employerId === employerId && item.kind === 'work'
    && item.day === date && !item.voided)) return 'duplicate';
  let work: EntryDraft['work'];
  let value: number | null;
  if (includesWork) {
    if (!attendance) return 'invalid';
    if (basis !== 'day') {
      // Piece or hourly pay is recorded as a full day whose wage is units x rate (as the database checks).
      const unitRate = parsePaise(amount);
      const units = parseUnits(input.units ?? '', basis);
      const extra = parsePaise(overtime || '0');
      if (attendance !== 'full' || !unitRate || !units || extra === null) return 'invalid';
      const wage = unitWage(unitRate, units);
      if (!wage || wage > 1_000_000_000) return 'invalid';
      work = { attendance, rate: wage, overtime: extra, basis, units, unitRate };
      value = wage + extra;
    } else if (attendance === 'absent') {
      work = { attendance, rate: 0, overtime: 0 };
      value = 0;
    } else {
      const entered = amount.trim();
      const base = entered ? parsePaise(entered) : employer.rate;
      const extra = parsePaise(overtime || '0');
      if (!base || extra === null) return 'invalid';
      const rate = dailyRateForEntry(base, attendance, voice && Boolean(entered));
      if (rate > 1_000_000_000) return 'invalid';
      work = { attendance, rate, overtime: extra };
      value = workAmount(rate, attendance, extra);
    }
  } else {
    value = parsePaise(amount);
    if (value === null || (kind !== 'statement' && value === 0)) return 'invalid';
  }
  const paymentAmount = includesPayment ? parsePaise(payment) : undefined;
  if (paymentAmount === null || paymentAmount === 0) return 'invalid';
  return {
    id: input.newId(), employerId, kind: includesPayment ? 'work' : kind as EntryKind,
    day: date, amount: value, work, paymentAmount, source: voice ? 'voice' : 'tap',
  };
}

/**
 * The employer's balance once this draft is saved, for the confirm screen ("इसके बाद बाकी ₹300").
 * Integer paise; an employer statement never changes the balance.
 */
export function balanceAfter(balance: { pending: number; advance: number }, draft: EntryDraft) {
  const net = balance.pending - balance.advance;
  const change = draft.kind === 'work' ? draft.amount - (draft.paymentAmount ?? 0)
    : draft.kind === 'payment' || draft.kind === 'advance' || draft.kind === 'deduction' ? -draft.amount : 0;
  const after = net + change;
  return { pending: Math.max(after, 0), advance: Math.max(-after, 0) };
}

/** Tenths as a plain number for display: 75 → "7.5", 120 → "12". */
export function formatUnits(unitsX10: number) {
  return unitsX10 % 10 ? (unitsX10 / 10).toFixed(1) : String(unitsX10 / 10);
}
