// Weekly summary, unpaid-wage alerts, the printable employer statement, and the offline outbox.
// All amounts are integer paise (rule 1); every text comes from fixed templates (rule 9).
import type { EntryDraft } from './diaryApi.ts';
import { daysBetween, demoDiaryData, type DiaryData, type Employer, type Entry, type Profile } from './demoLedger.ts';
import { formatDay } from './dates.ts';
import { formatMoney, formatMonth, type Language } from './format.ts';
import { t } from './i18n.ts';
import { lawDueDate } from './wages.ts';

const live = (entry: Entry) => !entry.voided;

function shiftDay(day: string, delta: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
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
    employer: overdue.employer.name, amount: formatMoney(overdue.due, language),
    from: formatDay(overdue.from, language, today), to: formatDay(overdue.to, language, today),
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
<table><thead><tr><th>${escape(t('date'))}</th><th class="n">${escape(t('unpaidAmount'))}</th><th>${escape(t('lawDueBy'))}</th>
<th class="n">${escape(t('daysLate'))}</th></tr></thead><tbody>${unpaid || `<tr><td colspan="4">${escape(t('noUnpaidDays'))}</td></tr>`}</tbody></table>
<p class="muted">${escape(t('lawNote'))}</p>` : '';
  const title = escape(t(complaint ? 'complaintTitle' : 'statementTitle'));
  const worker = [profile.name, profile.phone && '+91 ' + profile.phone].filter(Boolean).map((part) => escape(part)).join(' · ');
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${title}</title>
<style>
body{font-family:'Hind','Noto Sans Devanagari','Noto Sans Kannada',sans-serif;color:#14231B;margin:32px;font-size:14px}
header{display:flex;align-items:center;gap:14px;border-bottom:3px solid #C62828;padding-bottom:12px}
.logo{width:44px;height:44px;border-radius:10px;background:#C62828;color:#fff;font-size:28px;font-weight:700;display:flex;align-items:center;justify-content:center}
h1{font-size:22px;margin:0}h2{font-size:17px;margin:22px 0 0}.muted{color:#56665D}table{width:100%;border-collapse:collapse;margin-top:16px}
th,td{text-align:left;padding:7px 6px;border-bottom:1px solid #E1E8E3}.n{text-align:right;white-space:nowrap}
.totals{margin-top:18px;display:grid;grid-template-columns:1fr 1fr;gap:8px}.totals div{background:#F4F6F3;border-radius:8px;padding:8px 10px}
.owed{margin-top:14px;font-size:20px;font-weight:700;color:#0E5A3A}footer{margin-top:24px;font-size:12px;color:#56665D}
</style></head><body>
<header><div class="logo">₹</div><div><h1>${title}</h1>
<div class="muted">${escape(t('brand'))}${worker ? ' · ' + worker : ''}</div></div></header>
<p>${complaint ? `<em>${escape(t('complaintIntro'))}</em><br>` : ''}<strong>${escape(t('employer'))}:</strong> ${escape(employer.name)}<br>
<strong>${escape(t('period'))}:</strong> ${escape(month ? formatMonth(month, language) : t('allTime'))}<br>
<span class="muted">${escape(t('statementMade', { date: formatDay(today, language, today) }))}</span></p>
<table><thead><tr><th>${escape(t('date'))}</th><th>${escape(t('type'))}</th><th class="n">${escape(t('entryTotal'))}</th></tr></thead>
<tbody>${rows || `<tr><td colspan="3">${escape(t('noEntries'))}</td></tr>`}</tbody></table>
<div class="totals"><div>${escape(t('daysWorked'))}: <strong>${s.days}</strong></div>
<div>${escape(t('earnedAmount'))}: <strong>${money(s.earned)}</strong></div>
<div>${escape(t('received'))}: <strong>${money(s.received)}</strong></div>
<div>${escape(t('advances'))}: <strong>${money(s.advances)}</strong></div>
<div>${escape(t('deductions'))}: <strong>${money(s.deducted)}</strong></div></div>
<div class="owed">${owed}</div>
${lawSection}
<footer>${escape(t('statementFooter'))}</footer></body></html>`;
}

// ---------- Offline outbox ----------

/** A confirmed write waiting for the internet. Each draft keeps its UUID, so a retry never saves twice (rule 4). */
export type OutboxItem =
  | { type: 'entry'; draft: EntryDraft }
  | { type: 'employer'; employer: Employer }
  | { type: 'void'; commandId: string };

/** The ledger rows a confirmed draft creates, the same way save_entry splits work and payment. */
export function draftEntries(draft: EntryDraft, pending = false): Entry[] {
  const rows: Entry[] = [{
    id: draft.id, employerId: draft.employerId, kind: draft.kind, day: draft.day, amount: draft.amount, commandId: draft.id,
    work: draft.work, category: draft.category, pending: pending || undefined,
  }];
  if (draft.paymentAmount !== undefined) {
    rows.push({ id: draft.id + '-payment', commandId: draft.id, employerId: draft.employerId, kind: 'payment',
      day: draft.day, amount: draft.paymentAmount, pending: pending || undefined });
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
      entries = [...entries, ...draftEntries(item.draft, true)];
    } else if (item.type === 'void') {
      entries = entries.map((entry) => entry.commandId === item.commandId ? { ...entry, voided: true } : entry);
    }
  }
  return demoDiaryData(employers, entries, saved.profile);
}
