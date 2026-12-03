// Shared entry rules: turning form or voice fields into a draft, and the facts shown and read aloud
// before Confirm (R6). Money is parsed once into integer paise (rule 1).
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import { formatDay } from './dates.ts';
import type { EntryDraft } from './diaryApi.ts';
import { parsePaise, workAmount, type Attendance, type Employer, type Entry, type EntryKind } from './demoLedger.ts';
import { formatMoney, formatMonth, paiseToInput, type Language } from './format.ts';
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

// ---------- Evening check-in ----------

/**
 * "Did you work today?": the latest full or half day with each employer in the last 7 days, for employers not yet
 * recorded today. Newest first. Used for one-tap "same as last time" entries.
 */
export function checkinChoices(entries: Entry[], employers: Employer[], today: string) {
  const weekAgo = new Date(today + 'T00:00:00Z');
  weekAgo.setUTCDate(weekAgo.getUTCDate() - 7);
  const from = weekAgo.toISOString().slice(0, 10);
  const doneToday = new Set(entries.filter((entry) => entry.kind === 'work' && !entry.voided && entry.day === today).map((entry) => entry.employerId));
  const latest = new Map<string, Entry>();
  for (const entry of entries) {
    if (entry.kind !== 'work' || entry.voided || !entry.work || entry.work.attendance === 'absent') continue;
    if (entry.day < from || entry.day >= today || doneToday.has(entry.employerId)) continue;
    const before = latest.get(entry.employerId);
    if (!before || entry.day > before.day) latest.set(entry.employerId, entry);
  }
  return [...latest.values()].filter((entry) => employers.some((employer) => employer.id === entry.employerId && !employer.archived))
    .sort((a, b) => b.day.localeCompare(a.day));
}

/** Today's drafts for the chosen employers, like their last day (rate, attendance, overtime). Each still needs Confirm. */
export function checkinDrafts(chosen: Entry[], entries: Entry[], employers: Employer[], today: string, newId: () => string) {
  const drafts: EntryDraft[] = [];
  for (const entry of chosen) {
    const work = entry.work!;
    const built = buildDraft({
      employerId: entry.employerId, kind: 'work', day: today, month: today.slice(0, 7), attendance: work.attendance,
      amount: paiseToInput(work.basis && work.basis !== 'day' ? work.unitRate ?? 0 : work.rate), overtime: work.overtime ? paiseToInput(work.overtime) : '',
      payment: '', basis: work.basis ?? 'day', units: work.basis && work.basis !== 'day' && work.units ? String(work.units / 10) : undefined,
      entries: [...entries, ...drafts], employers, today, voice: false, newId,
    });
    if (typeof built !== 'string') drafts.push(built);
  }
  return drafts;
}

/**
 * The worker's usual choices, worked out from their own records on the device (nothing is sent anywhere): the employer
 * they recorded most in the last 30 days (latest wins a tie) and their most common attendance. Pre-fills the entry form.
 */
export function usualChoices(entries: Entry[], employers: Employer[], today: string) {
  const start = new Date(today + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - 30);
  const from = start.toISOString().slice(0, 10);
  const active = new Set(employers.filter((employer) => !employer.archived).map((employer) => employer.id));
  const recent = entries.filter((entry) => !entry.voided && !entry.sample && entry.kind === 'work' && entry.day >= from && active.has(entry.employerId));
  const count = new Map<string, { n: number; last: string }>();
  const attendance = new Map<Attendance, number>();
  for (const entry of recent) {
    const row = count.get(entry.employerId) ?? { n: 0, last: '' };
    count.set(entry.employerId, { n: row.n + 1, last: entry.day > row.last ? entry.day : row.last });
    if (entry.work) attendance.set(entry.work.attendance, (attendance.get(entry.work.attendance) ?? 0) + 1);
  }
  const employerId = [...count].sort((a, b) => b[1].n - a[1].n || b[1].last.localeCompare(a[1].last))[0]?.[0];
  const usual = [...attendance].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { employerId, attendance: usual && usual !== 'absent' ? usual : 'full' as Attendance };
}
