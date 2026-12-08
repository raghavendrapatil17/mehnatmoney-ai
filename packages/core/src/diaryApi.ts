// Saved-diary calls to Supabase, shared by the web and mobile apps. Each app passes its own client
// (with its own session storage) and id generator once, at start-up, with configureDiaryApi.
// Financial writes go only through save_entry and void_command (rules 4 and 5).
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { planRestore, sha256, type BackupPayload } from './backup.ts';
import { utf8Encode } from './utf8.ts';
import { readRecoveryCode, recoveryEmail, recoveryNameInput, toHex } from '../../../supabase/functions/_shared/recovery.ts';
import type { CrewAttendance, CrewData, CrewEntry, CrewMember } from './crew.ts';
import type { Language } from './format.ts';
import {
  SAMPLE_DAILY_RATE, emptyProfile, sampleEntriesFor, type Attendance, type Balance, type DiaryData, type DueDay, type Employer,
  type Entry, type ExpenseCategory, type NoWorkReason, type Profile, type VoicePreference, type WorkDetails,
} from './demoLedger.ts';

/** Bump when the consent text changes, so existing users see it again. */
export const CONSENT_VERSION = '3';

let supabase: SupabaseClient | null = null;
let newId: () => string = () => { throw new Error('configureDiaryApi was not called'); };

export function configureDiaryApi(client: SupabaseClient | null, makeId: () => string) {
  supabase = client;
  newId = makeId;
}

function client() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

export type EntryDraft = Entry & {
  source?: 'tap' | 'voice';
  work?: WorkDetails;
  paymentAmount?: number;
};

type Row = {
  id: string;
  employer_id: string;
  command_id: string | null;
  created_at: string;
  voided_at: string | null;
};

const pageSize = 500;

/** Every row of a table (RLS keeps it to the signed-in worker), in pages; `since` keeps only rows on or after a date. */
async function allRows<RowType>(table: string, columns: string, orderBy = 'id', since?: { column: string; day: string }): Promise<RowType[]> {
  const rows: RowType[] = [];
  for (let from = 0; ; from += pageSize) {
    let query = client().from(table).select(columns);
    if (since) query = query.gte(since.column, since.day);
    const { data, error } = await query.order(orderBy).range(from, from + pageSize - 1);
    if (error) throw error;
    const page = data as unknown as RowType[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function signInDiary(language: Language) {
  const auth = client().auth;
  const current = await auth.getSession();
  if (current.error) throw current.error;
  if (current.data.session) return current.data.session;
  const result = await auth.signInAnonymously({
    options: { data: { diary_consent_version: CONSENT_VERSION, diary_language: language } },
  });
  if (result.error) throw result.error;
  if (!result.data.session) throw new Error('Session unavailable');
  return result.data.session;
}

export async function ensureProfile(session: Session, language: Language) {
  const { error } = await client().from('profiles').upsert({
    id: session.user.id, language, consent_version: CONSENT_VERSION, consented_at: new Date().toISOString(),
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

export function hasCurrentConsent(session: Session) {
  return session.user.user_metadata?.diary_consent_version === CONSENT_VERSION;
}

/** Records the consent the user just gave on the consent screen. */
export async function recordConsent(session: Session, language: Language) {
  await ensureProfile(session, language);
  const { error } = await client().from('profiles').update({
    language, consent_version: CONSENT_VERSION, consented_at: new Date().toISOString(),
  }).eq('id', session.user.id);
  if (error) throw error;
  if (!hasCurrentConsent(session)) {
    const result = await client().auth.updateUser({
      data: { diary_consent_version: CONSENT_VERSION, diary_language: language },
    });
    if (result.error) throw result.error;
  }
}

/**
 * The diary. With `since`, only entries on or after that day are loaded (fast first screen); employers, balances,
 * unpaid days and the profile are always complete, because they come from the database's own totals. Such a diary is
 * marked `partial`, and screens that add up all-time history wait for the full one.
 */
export async function loadDiary(options: { since?: string } = {}): Promise<DiaryData> {
  const common = 'id,employer_id,command_id,created_at,voided_at,';
  const since = (column: string) => options.since ? { column, day: options.since } : undefined;
  const [employers, work, payments, deductions, statements, balances, dues, expenses, profile, noWork] = await Promise.all([
    allRows<{ id: string; name: string; default_daily_rate_paise: number | null; opening_balance_paise: number; archived_at: string | null;
      wage_period: 'day' | 'week' | 'month'; advance_cut_paise: number | null; phone: string | null }>(
      'employers', 'id,name,default_daily_rate_paise,opening_balance_paise,archived_at,wage_period,advance_cut_paise,phone'),
    allRows<Row & { work_date: string; earned_paise: number; attendance: Attendance; daily_rate_paise: number | null; overtime_paise: number;
      pay_basis: 'day' | 'piece' | 'hour'; units_x10: number | null; unit_rate_paise: number | null }>(
      'work_logs', common + 'work_date,earned_paise,attendance,daily_rate_paise,overtime_paise,pay_basis,units_x10,unit_rate_paise', 'id', since('work_date')),
    allRows<Row & { payment_date: string; amount_paise: number; kind: 'wage' | 'advance' }>(
      'payments', common + 'payment_date,amount_paise,kind', 'id', since('payment_date')),
    allRows<Row & { deduction_date: string; amount_paise: number }>('deductions', common + 'deduction_date,amount_paise', 'id', since('deduction_date')),
    allRows<Row & { period_start: string; stated_earnings_paise: number }>(
      'employer_statements', common + 'period_start,stated_earnings_paise', 'id', since('period_start')),
    // Balances and unpaid days come from the database views, the tested source of the money rules.
    allRows<{ employer_id: string; pending_paise: number; advance_held_paise: number }>(
      'employer_balances', 'employer_id,pending_paise,advance_held_paise', 'employer_id'),
    allRows<{ work_log_id: string; employer_id: string; work_date: string; earned_paise: number; due_paise: number }>(
      'work_log_dues', 'work_log_id,employer_id,work_date,earned_paise,due_paise', 'work_log_id'),
    // A database without the udhaar columns (before migrations 0011 and 0013) still loads the diary.
    allRows<Omit<Row, 'employer_id'> & { expense_date: string; amount_paise: number; category: ExpenseCategory | 'loan'; flow: 'in' | 'out'; party?: string | null; goods?: boolean }>(
      'expenses', 'id,command_id,created_at,voided_at,expense_date,amount_paise,category,flow,party,goods', 'id', since('expense_date'))
      .catch((error: { code?: string }) => {
        if (error?.code !== '42703') throw error;
        return allRows<Omit<Row, 'employer_id'> & { expense_date: string; amount_paise: number; category: ExpenseCategory | 'loan'; flow: 'in' | 'out'; party?: string | null; goods?: boolean }>(
          'expenses', 'id,command_id,created_at,voided_at,expense_date,amount_paise,category,flow', 'id', since('expense_date'));
      }),
    loadProfile(),
    // Older databases without the table still load the diary.
    allRows<{ day: string; reason: NoWorkReason; voided_at: string | null }>('no_work_days', 'day,reason,voided_at', 'day').catch(() => []),
  ]);

  function entry(row: Row, kind: Entry['kind'], day: string, amount: number): Entry & { createdAt: string } {
    return {
      id: row.id, commandId: row.command_id, employerId: row.employer_id, kind,
      day, amount, voided: Boolean(row.voided_at), createdAt: row.created_at,
    };
  }

  return {
    profile,
    partial: Boolean(options.since) || undefined,
    noWork: noWork.filter((row) => !row.voided_at).map(({ day, reason }) => ({ day, reason })),
    employers: employers.sort((a, b) => a.name.localeCompare(b.name)).map((row): Employer => ({
      id: row.id, name: row.name, rate: row.default_daily_rate_paise ?? 0,
      opening: row.opening_balance_paise, archived: Boolean(row.archived_at),
      period: row.wage_period ?? 'day', advanceCut: row.advance_cut_paise ? Number(row.advance_cut_paise) : undefined,
      phone: row.phone ?? undefined,
    })),
    entries: [
      ...work.map((row) => ({
        ...entry(row, 'work', row.work_date, Number(row.earned_paise)),
        work: { attendance: row.attendance, rate: Number(row.daily_rate_paise ?? 0), overtime: Number(row.overtime_paise),
          ...(row.pay_basis !== 'day' ? { basis: row.pay_basis, units: Number(row.units_x10), unitRate: Number(row.unit_rate_paise) } : {}) },
      })),
      ...payments.map((row) => entry(row, row.kind === 'wage' ? 'payment' : 'advance', row.payment_date, row.amount_paise)),
      ...deductions.map((row) => entry(row, 'deduction', row.deduction_date, row.amount_paise)),
      ...statements.map((row) => entry(row, 'statement', row.period_start, row.stated_earnings_paise)),
      ...expenses.map((row) => row.category === 'loan'
        ? { ...entry({ ...row, employer_id: '' }, row.flow === 'in' ? 'borrow' : 'repay', row.expense_date, Number(row.amount_paise)), party: row.party ?? '', ...(row.goods ? { goods: true } : {}) }
        : { ...entry({ ...row, employer_id: '' }, row.flow === 'in' ? 'income' : 'expense', row.expense_date, Number(row.amount_paise)), category: row.category }),
    ].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)),
    balances: Object.fromEntries(balances.map((row): [string, Balance] =>
      [row.employer_id, { pending: Number(row.pending_paise), advance: Number(row.advance_held_paise) }])),
    dues: dues.map((row): DueDay => ({
      workLogId: row.work_log_id, employerId: row.employer_id, day: row.work_date,
      earned: Number(row.earned_paise), due: Number(row.due_paise),
    })).sort((a, b) => a.day.localeCompare(b.day)),
  };
}

export async function saveEmployer(employer: Employer) {
  const { error } = await client().from('employers').upsert({
    id: employer.id, name: employer.name, default_daily_rate_paise: employer.rate || null,
    opening_balance_paise: employer.opening, wage_period: employer.period ?? 'day', advance_cut_paise: employer.advanceCut || null,
    phone: employer.phone || null,
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

/** Changes how often an employer pays and the daily advance cut. Neither changes a balance. */
export async function saveEmployerTerms(employerId: string, period: 'day' | 'week' | 'month', advanceCut?: number) {
  const { error } = await client().from('employers').update({ wage_period: period, advance_cut_paise: advanceCut || null })
    .eq('id', employerId);
  if (error) throw error;
}

/** The save_entry arguments for one confirmed draft. */
export function entryArgs(entry: EntryDraft) {
  const employer_id = entry.employerId;
  const amount_paise = entry.amount;
  const args = { p_idempotency_key: entry.id, p_source: entry.source ?? 'tap' };
  const date = entry.day;
  const { kind } = entry;
  let data: Record<string, unknown>;
  switch (kind) {
    case 'work':
      if (!entry.work) throw new Error('Work details required');
      data = { p_intent: 'RECORD_WORK', p_work: {
        employer_id, work_date: date, attendance: entry.work.attendance,
        daily_rate_paise: entry.work.rate || null, overtime_paise: entry.work.overtime,
        ...(entry.work.basis && entry.work.basis !== 'day'
          ? { pay_basis: entry.work.basis, units_x10: entry.work.units, unit_rate_paise: entry.work.unitRate } : {}),
      } };
      if (entry.paymentAmount !== undefined) {
        data.p_intent = 'RECORD_WORK_AND_PAYMENT';
        data.p_payment = { employer_id, payment_date: date, amount_paise: entry.paymentAmount };
      }
      break;
    case 'payment':
    case 'advance':
      data = { p_intent: kind === 'payment' ? 'RECORD_PAYMENT' : 'RECORD_ADVANCE',
        p_payment: { employer_id, payment_date: date, amount_paise } };
      break;
    case 'deduction':
      data = { p_intent: 'RECORD_DEDUCTION', p_deduction: { employer_id, deduction_date: date, amount_paise } };
      break;
    case 'expense':
    case 'income':
      data = { p_intent: kind === 'income' ? 'RECORD_INCOME' : 'RECORD_EXPENSE', p_expense: {
        expense_date: date, category: entry.category ?? 'other', amount_paise,
      } };
      break;
    case 'borrow':
    case 'repay':
      // Udhaar: kept with the worker's own money, marked as a loan, with who it is from (never an employer).
      data = { p_intent: kind === 'borrow' ? 'RECORD_BORROW' : 'RECORD_REPAY', p_expense: {
        expense_date: date, category: 'loan', amount_paise, party: entry.party, ...(entry.goods ? { goods: true } : {}),
      } };
      break;
    case 'statement': {
      const [year, month] = date.split('-').map(Number);
      const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
      data = { p_intent: 'RECORD_STATEMENT', p_statement: {
        employer_id, period_start: date, period_end: end,
        stated_earnings_paise: amount_paise,
      } };
      break;
    }
  }
  return { ...args, ...data };
}

export async function saveEntry(entry: EntryDraft) {
  const { error } = await client().rpc('save_entry', entryArgs(entry));
  if (error) throw error;
}

/** Several confirmed drafts in one transaction: all are saved or none (save_batch). Each keeps its own key. */
export async function saveEntries(entries: EntryDraft[]) {
  if (!entries.length) return;
  if (entries.length === 1) return saveEntry(entries[0]);
  const { error } = await client().rpc('save_batch', { p_items: entries.map(entryArgs) });
  if (error) throw error;
}


/** The worker's own details, or empty ones before the profile is filled in. */
export async function loadProfile(): Promise<Profile> {
  const { data, error } = await client().from('profiles')
    .select('display_name,phone,occupation,voice,savings_goal_paise,min_wage_paise').maybeSingle();
  if (error) throw error;
  if (!data) return emptyProfile;
  return {
    name: data.display_name ?? '', phone: data.phone ?? '', occupation: data.occupation ?? '',
    voice: (data.voice as VoicePreference | null) ?? 'female', goal: Number(data.savings_goal_paise ?? 0),
    minWage: Number(data.min_wage_paise ?? 0),
  };
}

export async function saveProfile(userId: string, profile: Profile) {
  const { error } = await client().from('profiles').update({
    display_name: profile.name.trim().slice(0, 80) || null, phone: profile.phone || null,
    occupation: profile.occupation || null, voice: profile.voice, savings_goal_paise: profile.goal || null,
    min_wage_paise: profile.minWage || null,
  }).eq('id', userId);
  if (error) throw error;
}

/** The signed-in user's id, for profile updates. */
export async function currentUserId() {
  const { data, error } = await client().auth.getUser();
  if (error || !data.user) throw error ?? new Error('Not signed in');
  return data.user.id;
}

export async function voidEntry(commandId: string) {
  const { error } = await client().rpc('void_command', { p_command_id: commandId });
  if (error) throw error;
}

/** Deletes every app record and the login, then clears the local session. */
export async function deleteAccount() {
  const { error } = await client().functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  await client().auth.signOut({ scope: 'local' });
}

/** Adds the PRD demo employer with labelled sample data for the given month, through save_entry. */
export async function addSampleDiary(name: string, month: string) {
  const employer: Employer = { id: newId(), name, rate: SAMPLE_DAILY_RATE, opening: 0 };
  await saveEmployer(employer);
  for (const entry of sampleEntriesFor(month, employer.id)) {
    await saveEntry({
      ...entry, id: newId(), source: 'tap',
      work: entry.kind === 'work' ? { attendance: 'full', rate: entry.amount, overtime: 0 } : undefined,
    });
  }
  return employer.id;
}

/** Runs the database discrepancy check for one employer statement. */
export async function checkDiscrepancy(statementId: string) {
  const { data, error } = await client().rpc('check_discrepancy', { p_statement_id: statementId });
  if (error) throw error;
  const row = (data as { expected_paise: number; stated_paise: number; days_recorded: number }[] | null)?.[0];
  if (!row) return null;
  return { expected: Number(row.expected_paise), stated: Number(row.stated_paise), days: Number(row.days_recorded) };
}

// ---------- Team mode (item 16) ----------

/** The mistri's workers and their days and payments. */
export async function loadCrew(): Promise<CrewData> {
  const [members, entries] = await Promise.all([
    allRows<{ id: string; name: string; rate_paise: number | null; archived_at: string | null }>('crew_members', 'id,name,rate_paise,archived_at', 'created_at'),
    allRows<{ id: string; member_id: string; command_id: string | null; kind: 'work' | 'payment'; entry_date: string;
      attendance: CrewAttendance | null; amount_paise: number; voided_at: string | null }>(
      'crew_entries', 'id,member_id,command_id,kind,entry_date,attendance,amount_paise,voided_at', 'entry_date'),
  ]);
  return {
    members: members.map((row) => ({ id: row.id, name: row.name, rate: Number(row.rate_paise ?? 0), archived: Boolean(row.archived_at) })),
    entries: entries.map((row) => ({
      id: row.id, memberId: row.member_id, commandId: row.command_id ?? undefined, kind: row.kind, day: row.entry_date,
      attendance: row.attendance ?? undefined, amount: Number(row.amount_paise), voided: Boolean(row.voided_at),
    })),
  };
}

export async function saveCrewMember(member: CrewMember) {
  const { error } = await client().from('crew_members').upsert(
    { id: member.id, name: member.name.trim().slice(0, 80), rate_paise: member.rate || null }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

/**
 * Saves a confirmed team day or a payment to one worker as one command. `commandKey` is created once per
 * confirmation and reused on retries (rule 4).
 */
export async function saveCrew(commandKey: string, items: Omit<CrewEntry, 'id'>[]) {
  if (!items.length) return;
  const { error } = await client().rpc('save_entry', {
    p_idempotency_key: commandKey, p_intent: 'RECORD_CREW', p_source: 'tap',
    p_crew: items.map((item) => ({
      member_id: item.memberId, kind: item.kind, entry_date: item.day, attendance: item.attendance ?? null, amount_paise: item.amount,
    })),
  });
  if (error) throw error;
}

/** Brings a checked backup into the signed-in diary (item 14). Every record goes through save_entry. */
export async function restoreBackup(backup: BackupPayload) {
  const [current, crew, account] = await Promise.all([loadDiary(), loadCrew(), currentUserId()]);
  const plan = planRestore(backup, current, crew, account);
  for (const employer of plan.employers) await saveEmployer(employer);
  for (const member of plan.members) await saveCrewMember(member);
  // Each record keeps a key made from its original, so a second restore saves nothing twice (rule 4).
  for (const draft of plan.drafts) await saveEntry(draft);
  for (const save of plan.crewSaves) await saveCrew(save.key, save.items);
  return { employers: plan.employers.length, entries: plan.drafts.length + plan.crewSaves.length, skipped: plan.skipped };
}

// ---------- Account recovery (item 7) ----------

/** The sign-in name for a recovery code; the same on the web and Android as on the server. */
export function recoveryEmailFor(code: string) {
  return recoveryEmail(toHex(sha256(utf8Encode(recoveryNameInput(code)))));
}

/** Makes a new recovery code for this account (any earlier code stops working). Shown once; never stored by the app. */
export async function createRecoveryCode(): Promise<string> {
  const { data, error } = await client().functions.invoke('recovery-code', { method: 'POST' });
  if (error) throw error;
  const code = readRecoveryCode(String((data as { code?: unknown } | null)?.code ?? ''));
  if (!code) throw new Error('No recovery code');
  return code;
}

/** Signs in to the diary that belongs to a recovery code. Returns false when the code is wrong. */
export async function signInWithRecoveryCode(typed: string) {
  const code = readRecoveryCode(typed);
  if (!code) return false;
  const { data, error } = await client().auth.signInWithPassword({ email: recoveryEmailFor(code), password: code });
  if (error || !data.session) {
    if (error && error.status !== 400 && error.status !== 422) throw error;
    return false;
  }
  return true;
}

// ---------- Employer confirms by link ----------

export type EmployerCheckRow = { date: string; kind: 'work' | 'payment' | 'advance' | 'deduction'; attendance?: 'full' | 'half' | 'absent'; amount: number };
export type EmployerCheckView = {
  worker_name: string | null; employer_name: string; period_from: string; period_to: string; rows: EmployerCheckRow[];
  days: number; earned_paise: number; paid_paise: number; deducted_paise: number; pending_paise: number;
  expires_at: string; answer: 'correct' | 'not_correct' | null; answered_at: string | null;
};
export type EmployerCheck = { id: string; createdAt: string; from: string; to: string; answer: 'correct' | 'not_correct' | null; note: string | null; answeredAt: string | null };

/** Freezes a copy of the records with one employer for the dates and returns the secret token for the link. */
export async function createEmployerCheck(employerId: string, from: string, to: string): Promise<string> {
  const { data, error } = await client().rpc('create_employer_check', { p_employer_id: employerId, p_from: from, p_to: to });
  if (error) throw error;
  return String(data);
}

/** The worker's checks with one employer and the employer's answers, newest first. */
export async function loadEmployerChecks(employerId: string): Promise<EmployerCheck[]> {
  const { data, error } = await client().from('employer_checks')
    .select('id,created_at,period_from,period_to,answer,answer_note,answered_at').eq('employer_id', employerId)
    .order('created_at', { ascending: false }).limit(20);
  if (error) throw error;
  return (data ?? []).map((row) => ({ id: row.id, createdAt: row.created_at, from: row.period_from, to: row.period_to,
    answer: row.answer, note: row.answer_note, answeredAt: row.answered_at }));
}

/** For the employer's page (no login): the frozen copy, or null when the link is wrong or expired. */
export async function getEmployerCheck(token: string): Promise<EmployerCheckView | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const { data, error } = await client().rpc('get_employer_check', { p_token: token });
  if (error) throw error;
  if (!data) return null;
  const view = data as EmployerCheckView;
  return { ...view, days: Number(view.days), earned_paise: Number(view.earned_paise), paid_paise: Number(view.paid_paise),
    deducted_paise: Number(view.deducted_paise), pending_paise: Number(view.pending_paise),
    rows: view.rows.map((row) => ({ ...row, amount: Number(row.amount) })) };
}

/** The employer's one answer. Returns false when it was already answered or the link expired. */
export async function answerEmployerCheck(token: string, answer: 'correct' | 'not_correct', note: string) {
  const { data, error } = await client().rpc('answer_employer_check', { p_token: token, p_answer: answer, p_note: note.trim().slice(0, 300) || null });
  if (error) throw error;
  return Boolean(data);
}

// ---------- Family helper link ----------

export type FamilyView = {
  worker_name: string | null; expires_at: string; as_of: string;
  employers: { name: string; pending_paise: number; advance_paise: number }[];
  /** Half-days worked in the last 30 days (a full day is 2). */
  days_x2: number; earned_paise: number; received_paise: number;
};

/** Makes a new read-only family link (any link already on is stopped) and returns its secret, shown only once. */
export async function createFamilyLink(): Promise<string> {
  const { data, error } = await client().rpc('create_family_link');
  if (error) throw error;
  return String(data);
}

/** Stops the family link: nobody can open it afterwards. */
export async function stopFamilyLink() {
  const { error } = await client().rpc('stop_family_link');
  if (error) throw error;
}

/** When the link that is on stops by itself, or null when no link is on. */
export async function familyLinkUntil(): Promise<string | null> {
  const { data, error } = await client().from('family_links').select('expires_at').is('revoked_at', null)
    .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1);
  if (error) throw error;
  return data?.[0]?.expires_at ?? null;
}

/** For the family member's page (no login): what employers owe and the last 30 days, or null when the link is off. */
export async function getFamilyView(token: string): Promise<FamilyView | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const { data, error } = await client().rpc('get_family_view', { p_token: token });
  if (error) throw error;
  if (!data) return null;
  const view = data as FamilyView;
  return { ...view, days_x2: Number(view.days_x2), earned_paise: Number(view.earned_paise), received_paise: Number(view.received_paise),
    employers: view.employers.map((row) => ({ name: row.name, pending_paise: Number(row.pending_paise), advance_paise: Number(row.advance_paise) })) };
}

// ---------- Employer phone and no-work days ----------

/** Sets or clears an employer's mobile number (10 digits). It is not money and does not change any balance. */
export async function saveEmployerPhone(employerId: string, phone: string | null) {
  const { error } = await client().from('employers').update({ phone: phone || null }).eq('id', employerId);
  if (error) throw error;
}

/** Marks a day as having no work. Not a money record; it can be cancelled with clearNoWork. */
export async function saveNoWork(day: string, reason: NoWorkReason) {
  const { error } = await client().from('no_work_days').insert({ day, reason });
  if (error) throw error;
}

export async function clearNoWork(day: string) {
  const { error } = await client().from('no_work_days').update({ voided_at: new Date().toISOString() }).eq('day', day).is('voided_at', null);
  if (error) throw error;
}

/** Changes an employer's daily rate for new entries. Saved days keep the rate stored with them (rule 5). */
export async function saveEmployerRate(employerId: string, rate: number) {
  const { error } = await client().from('employers').update({ default_daily_rate_paise: rate || null }).eq('id', employerId);
  if (error) throw error;
}

/** Sends one day of anonymous usage counts (only when the worker turned it on). No account or diary data. */
export async function reportUsage(app: 'android' | 'web', code: string, day: string, counts: Record<string, number>) {
  const { error } = await client().rpc('record_usage', { p_code: code, p_day: day, p_app: app, p_counts: counts });
  if (error) throw error;
}
