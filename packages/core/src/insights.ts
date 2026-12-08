// Weekly summary, unpaid-wage alerts, the printable employer statement, and the offline outbox.
// All amounts are integer paise (rule 1); every text comes from fixed templates (rule 9).
import { bold } from './share.ts';
import type { EntryDraft } from './diaryApi.ts';
import { daysBetween, demoDiaryData, type DiaryData, type Employer, type Entry, type Profile } from './demoLedger.ts';
import { formatDay } from './dates.ts';
import { formatMoney, formatMonth, type Language } from './format.ts';
import { t } from './i18n.ts';
import { lawDueDate, payPattern, type PayPattern } from './wages.ts';
import { spendingSummary } from './money.ts';

const live = (entry: Entry) => !entry.voided;

function shiftDay(day: string, delta: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

// ---------- How an employer pays ----------

/** The sentences for "How Suresh pays" (information only), in the current language. Empty when there is too little. */
export function payPatternLines(data: DiaryData, employer: Employer): string[] {
  const pattern: PayPattern | null = payPattern(data, employer);
  if (!pattern) return [];
  const delay = pattern.usualDelay === 0 ? t('paySameDay') : pattern.usualDelay === 1 ? t('payAfterOneDay')
    : t('payAfterDays', { days: pattern.usualDelay });
  return [delay, t('payOnTime', { percent: pattern.onTimePercent }), t('payShare', { percent: pattern.paidPercent })];
}

// ---------- Weekly summary ----------

/** The last 7 days, today included: days worked, earned, received from employers, and spent. */
export function weekSummary(entries: Entry[], today: string) {
  const start = shiftDay(today, -6);
  const inWeek = entries.filter((entry) => live(entry) && entry.day >= start && entry.day <= today);
  const sum = (kinds: Entry['kind'][]) => inWeek.filter((entry) => kinds.includes(entry.kind)).reduce((total, entry) => total + entry.amount, 0);
  const days = new Set(inWeek.filter((entry) => entry.kind === 'work' && entry.amount > 0).map((entry) => entry.day)).size;
  return { start, end: today, days, earned: sum(['work']), received: sum(['payment', 'advance']), spent: sum(['expense']) };
}

export function weekReply(language: Language, week: ReturnType<typeof weekSummary>) {
  const money = (paise: number) => formatMoney(paise, language);
  return t('replyWeek', {
    days: week.days, earned: money(week.earned), received: money(week.received), spent: money(week.spent),
  });
}

// ---------- Unpaid wage alerts ----------

export type Overdue = { employer: Employer; days: number; due: number; from: string; to: string };

/** Employers whose oldest unpaid work day is at least `minDays` old, longest wait first. */
export function overdueEmployers(data: DiaryData, today: string, minDays = 7): Overdue[] {
  return data.employers.filter((employer) => !employer.archived).flatMap((employer) => {
    const open = data.dues.filter((due) => due.employerId === employer.id && due.due > 0).sort((a, b) => a.day.localeCompare(b.day));
    if (!open.length) return [];
    const days = daysBetween(open[0].day, today);
    if (days < minDays) return [];
    const due = (data.balances[employer.id]?.pending ?? 0);
    if (due <= 0) return [];
    return [{ employer, days, due, from: open[0].day, to: open[open.length - 1].day }];
  }).sort((a, b) => b.days - a.days || b.due - a.due);
}

/** A polite reminder the worker can send on WhatsApp. The worker picks the chat and taps Send. */
export function reminderMessage(language: Language, overdue: Overdue, workerName: string, today: string) {
  return t('reminderMessage', {
    employer: overdue.employer.name, amount: bold(formatMoney(overdue.due, language)),
    from: bold(formatDay(overdue.from, language, today)), to: bold(formatDay(overdue.to, language, today)),
    name: workerName || t('yourWorker'),
  });
}

// ---------- Employer statement (PDF) ----------

const escape = (text: string) => text.replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

/** Rows and totals for one employer, for one month or for all time. */
export function statementData(data: DiaryData, employerId: string, month?: string) {
  const rows = data.entries.filter((entry) => live(entry) && entry.employerId === employerId && entry.kind !== 'statement'
    && (!month || entry.day.startsWith(month))).sort((a, b) => a.day.localeCompare(b.day));
  const sum = (kind: Entry['kind']) => rows.filter((entry) => entry.kind === kind).reduce((total, entry) => total + entry.amount, 0);
  const balance = data.balances[employerId] ?? { pending: 0, advance: 0 };
  return {
    rows, days: rows.filter((entry) => entry.kind === 'work' && entry.amount > 0).length,
    earned: sum('work'), received: sum('payment'), advances: sum('advance'), deducted: sum('deduction'), balance,
  };
}

/** A one-page statement as HTML, printed to PDF by the phone or browser. Every value is escaped. */
/** The app mark (small version, as on the app icon) for printed pages. */
const LOGO_SVG = '<svg class="logo" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="112" fill="#0E5A3A"/>'
  + '<rect x="140" y="92" width="250" height="318" rx="28" fill="#CFE6D9" transform="rotate(7 265 251)"/>'
  + '<rect x="118" y="92" width="260" height="330" rx="28" fill="#fff"/><rect x="118" y="92" width="44" height="330" rx="22" fill="#E3F1E8"/>'
  + '<path d="M200 160h108M200 205h108M200 160c70 0 88 22 88 45s-30 52-88 52l100 86" fill="none" stroke="#0E5A3A" stroke-width="36" stroke-linecap="round" stroke-linejoin="round"/>'
  + '<circle cx="372" cy="392" r="64" fill="#0E5A3A"/><circle cx="372" cy="392" r="54" fill="#F2A516"/>'
  + '<rect x="360" y="360" width="24" height="42" rx="12" fill="#0B3D29"/></svg>';

/** The print styling shared by the wage statement and the monthly report (A4, readable in every script). */
const printCss = `@page{size:A4;margin:14mm 12mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Hind','Noto Sans Devanagari','Noto Sans Kannada','Noto Sans Tamil','Noto Sans Telugu','Noto Sans Bengali',sans-serif;color:#14231B;margin:0;font-size:13px;line-height:1.45}
header{display:flex;align-items:center;gap:12px;border-bottom:3px solid #0E5A3A;padding-bottom:10px}
.logo{flex:none;width:42px;height:42px;display:block}
h1{font-size:20px;margin:0}h2{font-size:15px;margin:20px 0 0}.muted{color:#56665D}
.meta{margin:12px 0 0;display:grid;grid-template-columns:auto 1fr;gap:2px 10px}
table{width:100%;border-collapse:collapse;margin-top:12px;table-layout:fixed}
thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}
th{font-weight:700;background:#F4F6F3}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #E1E8E3;vertical-align:top;overflow-wrap:anywhere}
.n{text-align:right;white-space:nowrap}
.totals td{border:1px solid #E1E8E3;background:#F9FBF9}
.owed{margin-top:12px;padding:10px 12px;border-radius:8px;background:#E3F1E8;font-size:18px;font-weight:700;color:#0E5A3A;break-inside:avoid}
.law{break-inside:avoid}
footer{margin-top:18px;padding-top:8px;border-top:1px solid #E1E8E3;font-size:11px;color:#56665D}
`;

export function statementHtml(data: DiaryData, employerId: string, language: Language, profile: Profile, today: string, month?: string,
  complaint = false) {
  const employer = data.employers.find((item) => item.id === employerId);
  if (!employer) return '';
  const money = (paise: number) => escape(formatMoney(paise, language));
  const s = statementData(data, employerId, month);
  const sign: Partial<Record<Entry['kind'], string>> = { payment: '−', advance: '−', deduction: '−' };
  const rows = s.rows.map((entry) => `<tr><td>${escape(formatDay(entry.day, language, today))}</td>
    <td>${escape(t(entry.kind))}${entry.work ? ' · ' + escape(t(entry.work.attendance)) : ''}</td>
    <td class="n">${sign[entry.kind] ?? ''}${money(entry.amount)}</td></tr>`).join('');
  const owed = s.balance.advance ? `${escape(t('advanceHeld'))}: ${money(s.balance.advance)}` : `${escape(t('pendingNow'))}: ${money(s.balance.pending)}`;
  // The complaint pack adds every unpaid work day with its legal due date (Code on Wages, section 17).
  const unpaid = complaint ? data.dues.filter((due) => due.employerId === employerId && due.due > 0)
    .sort((a, b) => a.day.localeCompare(b.day)).map((due) => {
      const dueBy = lawDueDate(due.day, employer.period ?? 'day');
      const late = daysBetween(dueBy, today);
      return `<tr><td>${escape(formatDay(due.day, language, today))}</td><td class="n">${money(due.due)}</td>
        <td>${escape(formatDay(dueBy, language, today))}</td><td class="n">${late > 0 ? late : '—'}</td></tr>`;
    }).join('') : '';
  const lawSection = complaint ? `<h2>${escape(t('unpaidSection'))}</h2>
<table><colgroup><col style="width:28%"><col style="width:20%"><col><col style="width:16%"></colgroup><thead><tr><th>${escape(t('date'))}</th><th class="n">${escape(t('unpaidAmount'))}</th><th>${escape(t('lawDueBy'))}</th>
<th class="n">${escape(t('daysLate'))}</th></tr></thead><tbody>${unpaid || `<tr><td colspan="4">${escape(t('noUnpaidDays'))}</td></tr>`}</tbody></table>
<p class="muted law">${escape(t('lawNote'))}</p>` : '';
  const title = escape(t(complaint ? 'complaintTitle' : 'statementTitle'));
  const worker = [profile.name, profile.phone && '+91 ' + profile.phone].filter(Boolean).map((part) => escape(part)).join(' · ');
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${title}</title>
<style>
${printCss}</style></head><body>
<header>${LOGO_SVG}<div><h1>${title}</h1>
<div class="muted">${escape(t('brand'))}${worker ? ' · ' + worker : ''}</div></div></header>
${complaint ? `<p style="margin:12px 0 0"><em>${escape(t('complaintIntro'))}</em></p>` : ''}
<div class="meta"><b>${escape(t('employer'))}:</b><span>${escape(employer.name)}</span>
<b>${escape(t('period'))}:</b><span>${escape(month ? formatMonth(month, language) : t('allTime'))}</span></div>
<p class="muted" style="margin:4px 0 0">${escape(t('statementMade', { date: formatDay(today, language, '0001-01-01') }))}</p>
<table><colgroup><col style="width:28%"><col><col style="width:22%"></colgroup><thead><tr><th>${escape(t('date'))}</th><th>${escape(t('type'))}</th><th class="n">${escape(t('entryTotal'))}</th></tr></thead>
<tbody>${rows || `<tr><td colspan="3">${escape(t('noEntries'))}</td></tr>`}</tbody></table>
<table class="totals"><tr><td>${escape(t('daysWorked'))}: <strong>${s.days}</strong></td>
<td>${escape(t('earnedAmount'))}: <strong>${money(s.earned)}</strong></td>
<td>${escape(t('received'))}: <strong>${money(s.received)}</strong></td></tr>
<tr><td>${escape(t('advances'))}: <strong>${money(s.advances)}</strong></td>
<td>${escape(t('deductions'))}: <strong>${money(s.deducted)}</strong></td><td></td></tr></table>
<div class="owed">${owed}</div>
${lawSection}
<footer>${escape(t('statementFooter'))}</footer></body></html>`;
}

// ---------- Yearly income proof ----------

/** The financial year (April to March) that a day falls in, by its starting year: 2026-12-06 → 2026, 2027-02-01 → 2026. */
export function financialYear(day: string) {
  const [year, month] = day.split('-').map(Number);
  return month >= 4 ? year : year - 1;
}

/**
 * One financial year of wages from the worker's own records, for a bank, a loan or a scheme form: per employer the
 * days worked (in halves, so a half day is exact), wages earned, money received (wages and advances) and cuts.
 * Sample and cancelled entries are left out; spending, money added and loans are not wages and are not counted.
 */
export function yearIncome(data: DiaryData, startYear: number) {
  const from = `${startYear}-04-01`;
  const to = `${startYear + 1}-03-31`;
  const rows = data.entries.filter((entry) => live(entry) && !entry.sample && entry.employerId && entry.day >= from && entry.day <= to);
  const byEmployer = new Map<string, { name: string; halfDays: number; earned: number; received: number; deducted: number }>();
  const months = new Set<string>();
  for (const entry of rows) {
    const name = data.employers.find((employer) => employer.id === entry.employerId)?.name ?? '';
    const line = byEmployer.get(entry.employerId) ?? { name, halfDays: 0, earned: 0, received: 0, deducted: 0 };
    if (entry.kind === 'work' && entry.amount > 0) {
      line.earned += entry.amount;
      line.halfDays += entry.work?.attendance === 'half' ? 1 : 2;
      months.add(entry.day.slice(0, 7));
    } else if (entry.kind === 'payment' || entry.kind === 'advance') line.received += entry.amount;
    else if (entry.kind === 'deduction') line.deducted += entry.amount;
    else continue;
    byEmployer.set(entry.employerId, line);
  }
  const employers = [...byEmployer.values()].filter((line) => line.earned || line.received || line.deducted)
    .sort((a, b) => b.earned - a.earned || a.name.localeCompare(b.name));
  const total = (key: 'halfDays' | 'earned' | 'received' | 'deducted') => employers.reduce((sum, line) => sum + line[key], 0);
  return { from, to, employers, halfDays: total('halfDays'), earned: total('earned'), received: total('received'),
    deducted: total('deducted'), months: months.size };
}

/** Days from half-day counts: 9 → "4½". */
export function daysText(halfDays: number) {
  return `${Math.floor(halfDays / 2)}${halfDays % 2 ? '½' : ''}`;
}

/** The yearly income proof as a printable page. Plainly marked as the worker's own record, not a certificate. */
export function yearIncomeHtml(data: DiaryData, startYear: number, language: Language, profile: Profile, today: string) {
  const money = (paise: number) => escape(formatMoney(paise, language));
  const year = yearIncome(data, startYear);
  const title = escape(t('incomeProofTitle'));
  const worker = [profile.name, profile.phone && '+91 ' + profile.phone].filter(Boolean).map((part) => escape(part)).join(' · ');
  const rows = year.employers.map((line) => `<tr><td>${escape(line.name)}</td><td class="n">${daysText(line.halfDays)}</td>
    <td class="n">${money(line.earned)}</td><td class="n">${money(line.received)}</td><td class="n">${money(line.deducted)}</td></tr>`).join('');
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${title}</title>
<style>
${printCss}</style></head><body>
<header>${LOGO_SVG}<div><h1>${title}</h1>
<div class="muted">${escape(t('brand'))}${worker ? ' · ' + worker : ''}</div></div></header>
<div class="meta"><b>${escape(t('period'))}:</b><span>${escape(t('financialYear', { from: formatDay(year.from, language, '0001-01-01'), to: formatDay(year.to, language, '0001-01-01') }))}</span>
${profile.occupation ? `<b>${escape(t('workType'))}:</b><span>${escape(t('job_' + profile.occupation))}</span>` : ''}</div>
<p class="muted" style="margin:4px 0 0">${escape(t('statementMade', { date: formatDay(today, language, '0001-01-01') }))}</p>
<table><colgroup><col><col style="width:13%"><col style="width:19%"><col style="width:19%"><col style="width:16%"></colgroup><thead><tr><th>${escape(t('employer'))}</th><th class="n">${escape(t('daysWorked'))}</th>
<th class="n">${escape(t('earnedAmount'))}</th><th class="n">${escape(t('received'))}</th><th class="n">${escape(t('deductions'))}</th></tr></thead>
<tbody>${rows || `<tr><td colspan="5">${escape(t('noEntries'))}</td></tr>`}</tbody></table>
<table class="totals"><tr><td>${escape(t('daysWorked'))}: <strong>${daysText(year.halfDays)}</strong></td>
<td>${escape(t('monthsWorked'))}: <strong>${year.months}</strong></td></tr>
<tr><td>${escape(t('earnedAmount'))}: <strong>${money(year.earned)}</strong></td>
<td>${escape(t('received'))}: <strong>${money(year.received)}</strong></td></tr></table>
<div class="owed">${escape(t('incomeProofTotal', { amount: formatMoney(year.received, language) }))}</div>
<footer>${escape(t('incomeProofFooter'))}</footer></body></html>`;
}

// ---------- Offline outbox ----------

/** A confirmed write waiting for the internet. Each draft keeps its UUID, so a retry never saves twice (rule 4). */
// `failed` marks an upload the server refused. It is never dropped silently: it stays on the phone, shown to the
// worker with Retry, Edit and Discard, and later uploads carry on without it.
export type OutboxItem = (
  | { type: 'entry'; draft: EntryDraft }
  | { type: 'batch'; drafts: EntryDraft[] }
  | { type: 'employer'; employer: Employer }
  | { type: 'void'; commandId: string }
) & { failed?: boolean };

/** A stable id for an outbox item, for Retry and Discard. */
export function outboxKey(item: OutboxItem) {
  if (item.type === 'entry') return item.draft.id;
  if (item.type === 'batch') return item.drafts[0]?.id ?? 'batch';
  if (item.type === 'employer') return item.employer.id;
  return 'void-' + item.commandId;
}

/** Outbox items waiting to upload (not the refused ones). */
export const waitingItems = (outbox: OutboxItem[]) => outbox.filter((item) => !item.failed);
export const failedItems = (outbox: OutboxItem[]) => outbox.filter((item) => item.failed);

/** The ledger rows a confirmed draft creates, the same way save_entry splits work and payment. */
export function draftEntries(draft: EntryDraft, pending = false, failed = false): Entry[] {
  const rows: Entry[] = [{
    id: draft.id, employerId: draft.employerId, kind: draft.kind, day: draft.day, amount: draft.amount, commandId: draft.id,
    work: draft.work, category: draft.category, party: draft.party, goods: draft.goods, pending: pending || undefined, failed: failed || undefined,
  }];
  if (draft.paymentAmount !== undefined) {
    rows.push({ id: draft.id + '-payment', commandId: draft.id, employerId: draft.employerId, kind: 'payment',
      day: draft.day, amount: draft.paymentAmount, pending: pending || undefined, failed: failed || undefined });
  }
  return rows;
}

/**
 * The diary as the worker should see it while writes wait to upload: saved data plus queued
 * employers and entries (marked pending), with queued cancellations applied. Balances are
 * recomputed with the same rules as the database views.
 */
export function applyOutbox(saved: DiaryData, outbox: OutboxItem[]): DiaryData {
  if (!outbox.length) return saved;
  let employers = saved.employers;
  let entries = saved.entries;
  for (const item of outbox) {
    if (item.type === 'employer' && !employers.some((employer) => employer.id === item.employer.id)) {
      employers = [...employers, item.employer];
    } else if (item.type === 'entry' && !entries.some((entry) => entry.id === item.draft.id)) {
      entries = [...entries, ...draftEntries(item.draft, true, item.failed)];
    } else if (item.type === 'batch') {
      for (const draft of item.drafts) {
        if (!entries.some((entry) => entry.id === draft.id)) entries = [...entries, ...draftEntries(draft, true, item.failed)];
      }
    } else if (item.type === 'void') {
      entries = entries.map((entry) => entry.commandId === item.commandId ? { ...entry, voided: true } : entry);
    }
  }
  // Refused uploads are left out of the diary and every total; the app lists them from the outbox instead.
  return demoDiaryData(employers, entries.filter((entry) => !entry.failed), saved.profile);
}

/**
 * Monthly report (PDF): days, wages, payments and cuts per employer, spending by category and what was saved, from the
 * worker's own records, for bank or loan paperwork. Fixed text (rule 9); money is integer paise (rule 1).
 */
export function monthlyReport(data: DiaryData, month: string) {
  const live = data.entries.filter((entry) => !entry.voided && entry.day.startsWith(month));
  const sum = (list: Entry[]) => list.reduce((total, entry) => total + entry.amount, 0);
  const employers = data.employers.map((employer) => {
    const mine = live.filter((entry) => entry.employerId === employer.id);
    const work = mine.filter((entry) => entry.kind === 'work');
    return {
      employer, days: work.filter((entry) => entry.amount > 0).length, earned: sum(work),
      received: sum(mine.filter((entry) => entry.kind === 'payment' || entry.kind === 'advance')),
      deducted: sum(mine.filter((entry) => entry.kind === 'deduction')),
      pending: data.balances[employer.id]?.pending ?? 0,
    };
  }).filter((row) => row.days || row.earned || row.received || row.deducted);
  const spending = spendingSummary(data.entries, month);
  const received = employers.reduce((total, row) => total + row.received, 0);
  return {
    employers, spending, received, spent: spending.total, saved: received - spending.total,
    earned: employers.reduce((total, row) => total + row.earned, 0), days: employers.reduce((total, row) => total + row.days, 0),
    pendingAll: Object.values(data.balances).reduce((total, balance) => total + balance.pending, 0),
  };
}

export function monthlyReportHtml(data: DiaryData, month: string, language: Language, profile: Profile, today: string) {
  const money = (paise: number) => escape(formatMoney(paise, language));
  const r = monthlyReport(data, month);
  const title = escape(t('reportTitle')) + ' · ' + escape(formatMonth(month, language));
  const worker = [profile.name, profile.phone && '+91 ' + profile.phone].filter(Boolean).map((part) => escape(part)).join(' · ');
  const rows = r.employers.map((row) => `<tr><td>${escape(row.employer.name)}</td><td class="n">${row.days}</td>
    <td class="n">${money(row.earned)}</td><td class="n">${money(row.received)}</td><td class="n">${row.deducted ? '−' + money(row.deducted) : '—'}</td></tr>`).join('');
  const spend = r.spending.byCategory.map(([category, amount]) => `<tr><td>${escape(t('cat_' + category))}</td><td class="n">${money(amount)}</td></tr>`).join('');
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${title}</title>
<style>
${printCss}</style></head><body>
<header>${LOGO_SVG}<div><h1>${title}</h1>
<div class="muted">${escape(t('brand'))}${worker ? ' · ' + worker : ''}</div></div></header>
<p class="muted" style="margin:10px 0 0">${escape(t('reportIntro', { month: formatMonth(month, language) }))}</p>
<p class="muted" style="margin:2px 0 0">${escape(t('statementMade', { date: formatDay(today, language, '0001-01-01') }))}</p>
<h2>${escape(t('reportByEmployer'))}</h2>
<table><colgroup><col><col style="width:12%"><col style="width:20%"><col style="width:20%"><col style="width:18%"></colgroup>
<thead><tr><th>${escape(t('employer'))}</th><th class="n">${escape(t('daysWorked'))}</th><th class="n">${escape(t('earnedAmount'))}</th>
<th class="n">${escape(t('received'))}</th><th class="n">${escape(t('deductions'))}</th></tr></thead>
<tbody>${rows || `<tr><td colspan="5">${escape(t('noEntries'))}</td></tr>`}</tbody></table>
<table class="totals"><tr><td>${escape(t('daysWorked'))}: <strong>${r.days}</strong></td><td>${escape(t('earnedAmount'))}: <strong>${money(r.earned)}</strong></td>
<td>${escape(t('received'))}: <strong>${money(r.received)}</strong></td></tr></table>
<h2>${escape(t('reportSpending'))}</h2>
<table><colgroup><col><col style="width:24%"></colgroup><tbody>${spend || `<tr><td colspan="2">${escape(t('noEntries'))}</td></tr>`}
<tr><td><strong>${escape(t('expense'))}</strong></td><td class="n"><strong>${money(r.spent)}</strong></td></tr></tbody></table>
<div class="owed">${escape(t('reportSaved'))}: ${r.saved < 0 ? '−' : ''}${money(Math.abs(r.saved))}</div>
<p style="margin:10px 0 0"><b>${escape(t('reportPending'))}:</b> ${money(r.pendingAll)}</p>
<footer>${escape(t('statementFooter'))}</footer></body></html>`;
}

/**
 * The monthly share picture's content, as text ready to draw (web canvas) or lay out (Android card): header, the
 * earned total with days, received and pending, three tiles, one row per employer, and a footer with the date.
 */
export function shareCard(data: DiaryData, month: string, language: Language, today: string) {
  const money = (paise: number) => formatMoney(paise, language);
  const report = monthlyReport(data, month);
  const deducted = report.employers.reduce((sum, row) => sum + row.deducted, 0);
  const advances = data.entries.filter((entry) => !entry.voided && entry.kind === 'advance' && entry.day.startsWith(month))
    .reduce((sum, entry) => sum + entry.amount, 0);
  return {
    brand: t('brand'), month: formatMonth(month, language), worker: data.profile.name.trim(),
    headline: t('totalEarned'), amount: money(report.earned), days: t('daysCount', { count: report.days }),
    received: money(report.received) + ' ' + t('received'), pending: money(report.pendingAll) + ' ' + t('pendingShort'),
    progress: report.earned ? Math.min(100, Math.round(report.received * 100 / report.earned)) : 0,
    tiles: [{ label: t('advances'), value: money(advances) }, { label: t('deductions'), value: money(deducted) }, { label: t('expense'), value: money(report.spent) }],
    rows: report.employers.slice(0, 6).map((row) => ({
      name: row.employer.name, detail: t('daysCount', { count: row.days }) + ' · ' + money(row.earned),
      pending: row.pending > 0 ? money(row.pending) + ' ' + t('pendingShort') : '✓',
    })),
    more: Math.max(0, report.employers.length - 6),
    footer: t('shareFooter') + ' · ' + formatDay(today, language, '0001-01-01'),
  };
}
export type ShareCard = ReturnType<typeof shareCard>;
