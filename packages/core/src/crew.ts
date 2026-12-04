// Team mode (item 16): a mistri's own record of their workers' days and what they have paid them.
// Money is integer paise (rule 1). Records are saved only through save_entry after Confirm (rules 3 and 4).
import { formatMoney, type Language } from './format.ts';
import { t } from './i18n.ts';
import { bold } from './share.ts';
import { nameKey } from './voiceEntry.ts';

export type CrewAttendance = 'full' | 'half' | 'absent';

export type CrewMember = { id: string; name: string; rate: number; archived?: boolean };

export type CrewEntry = {
  id: string;
  memberId: string;
  commandId?: string;
  kind: 'work' | 'payment';
  day: string;
  attendance?: CrewAttendance;
  amount: number;
  voided?: boolean;
};

export type CrewData = { members: CrewMember[]; entries: CrewEntry[] };

/** One day's pay for a worker: the full rate, half of it (rounded down to the paisa), or nothing. */
export function crewDayPay(rate: number, attendance: CrewAttendance) {
  if (!Number.isSafeInteger(rate) || rate < 0) throw new Error('rate must be whole paise');
  if (attendance === 'full') return rate;
  if (attendance === 'half') return Math.floor(rate / 2);
  return 0;
}

/** Earned, paid and still to pay for each worker, from live (not cancelled) entries. */
export function crewBalances(data: CrewData) {
  const result: Record<string, { days: number; earned: number; paid: number; pending: number }> = {};
  for (const member of data.members) result[member.id] = { days: 0, earned: 0, paid: 0, pending: 0 };
  for (const entry of data.entries) {
    const row = result[entry.memberId];
    if (!row || entry.voided) continue;
    if (entry.kind === 'work') {
      row.earned += entry.amount;
      if (entry.attendance === 'full') row.days += 2;
      else if (entry.attendance === 'half') row.days += 1;
    } else row.paid += entry.amount;
  }
  for (const row of Object.values(result)) {
    row.pending = row.earned - row.paid;
    row.days = row.days / 2;
  }
  return result;
}

/** What has already been marked for a day, by worker. */
export function crewMarks(data: CrewData, day: string) {
  const marks: Record<string, CrewAttendance> = {};
  for (const entry of data.entries) {
    if (!entry.voided && entry.kind === 'work' && entry.day === day && entry.attendance) marks[entry.memberId] = entry.attendance;
  }
  return marks;
}

/** The items for one confirmed team day: only workers marked now and not already saved for that day. */
export function crewDayItems(data: CrewData, day: string, marks: Record<string, CrewAttendance>) {
  const saved = crewMarks(data, day);
  return data.members.filter((member) => !member.archived && marks[member.id] && !saved[member.id]).map((member) => ({
    memberId: member.id, kind: 'work' as const, day, attendance: marks[member.id], amount: crewDayPay(member.rate, marks[member.id]),
  }));
}

/** A worker's record as a message the mistri can send them. */
export function crewShareText(data: CrewData, member: CrewMember, mistri: string, language: Language) {
  const row = crewBalances(data)[member.id] ?? { days: 0, earned: 0, paid: 0, pending: 0 };
  const money = (paise: number) => formatMoney(paise, language);
  return t('teamShareText', {
    name: bold(member.name), days: row.days, earned: money(row.earned), paid: money(row.paid), pending: bold(money(Math.max(0, row.pending))),
    mistri: mistri || t('yourWorker'),
  });
}

// ---------- Attendance by voice ----------

const halfCues = new Set(['आधा', 'आधे', 'आधी', 'half', 'aadha', 'adha', 'ಅರ್ಧ', 'அரை', 'సగం', 'अर्धा', 'আধা', 'অর্ধেক']);
const absentCues = new Set(['नहीं', 'नही', 'nahi', 'nahin', 'not', 'absent', 'छुट्टी', 'chhutti', 'chutti', 'गैरहाज़िर', 'ग़ैरहाज़िर',
  'ಇಲ್ಲ', 'ರಜೆ', 'இல்லை', 'లేదు', 'नाही', 'আসেনি', 'না']);
const allWords = new Set(['सब', 'सभी', 'sab', 'all', 'everyone', 'ಎಲ್ಲರೂ', 'எல்லோரும்', 'అందరూ', 'सगळे', 'সবাই']);

/**
 * "राजू और मोहन आए, सोहन आधा दिन" → Raju full, Mohan full, Sohan half. Names are matched in any script; each name takes
 * the attendance said after it in the same part of the sentence (half or not-came words), otherwise a full day.
 * "सब आए" marks everyone. Only fills the marks; the mistri still reviews and confirms (rule 3).
 */
export function crewMarksFromSpeech(text: string, members: CrewMember[]) {
  const active = members.filter((member) => !member.archived);
  const clauses = text.toLowerCase().split(/[,।;.!?]|\s(?:फिर|then|ಮತ್ತೆ)\s/);
  const marks: Record<string, CrewAttendance> = {};
  for (const clause of clauses) {
    const words = clause.split(/\s+/).filter(Boolean).map((word) => word.replace(/[^\p{L}\p{M}\p{N}]/gu, ''));
    const cue = words.some((word) => halfCues.has(word)) ? 'half' : words.some((word) => absentCues.has(word)) ? 'absent' : 'full';
    const named = active.filter((member) => {
      const keys = [nameKey(member.name), nameKey(member.name.split(/\s+/)[0])];
      return words.some((word) => keys.includes(nameKey(word)));
    });
    if (!named.length && words.some((word) => allWords.has(word))) {
      for (const member of active) marks[member.id] = cue;
    }
    for (const member of named) marks[member.id] = cue;
  }
  return marks;
}
