import { diaryMonth } from '../../../supabase/functions/_shared/diaryDates.ts';
import type { VoiceCommand } from '../../../supabase/functions/_shared/voiceCommand.ts';
import { parsePaise, type Attendance, type Employer, type EntryKind } from './demoLedger.ts';
import { paiseToInput } from './format.ts';
import { overtimePay } from './wages.ts';

export type EntryFormKind = EntryKind | 'workAndPayment';

export type VoiceEntryFields = {
  kind: EntryFormKind;
  employerId: string;
  day: string;
  month: string;
  attendance: Attendance | '';
  amount: string;
  overtime: string;
  payment: string;
  /** Overtime said in hours, for the form's hours box when no rate is known yet. */
  overtimeHours?: string;
};

const recordKinds: Partial<Record<VoiceCommand['intent'], EntryFormKind>> = {
  RECORD_WORK: 'work',
  RECORD_WORK_AND_PAYMENT: 'workAndPayment',
  RECORD_PAYMENT: 'payment',
  RECORD_ADVANCE: 'advance',
  RECORD_DEDUCTION: 'deduction',
  RECORD_STATEMENT: 'statement',
};

// Devanagari consonants and initial vowels in rough Latin, so "रमेश" and "Ramesh" can be compared.
const devanagari: Record<string, string> = {
  'ऎ': 'e', 'ऒ': 'o',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l', 'ं': 'n', 'ँ': 'n',
  'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'r', 'ए': 'e', 'ऐ': 'e', 'ओ': 'o', 'औ': 'o',
};
const nukta: Record<string, string> = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'r', 'ढ': 'rh', 'फ': 'f', 'य': 'y' };

const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

/** A spelling-insensitive sound key across Latin, Devanagari and Kannada: digraphs folded, later vowels dropped. */
export function nameKey(name: string): string {
  const chars = [...name.normalize('NFD')].map((char) => {
    const code = char.charCodeAt(0);
    // Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu and Kannada blocks follow Devanagari's layout, 0x80 apart.
    // Tamil ச is usually an "s" at the start of a name (Suresh, Selvam).
    if (code === 0x0B9A) return 'स';
    return code >= 0x0980 && code <= 0x0CFF ? String.fromCharCode(0x0900 + (code & 0x7F)) : char;
  });
  // Vowel signs and the vowel implied after a consonant become a placeholder "a" (dropped later), so two consonants
  // never run together by accident: "सोहन" stays s-h-n like "Sohan", instead of "sh" folding into "s".
  const consonant = (char: string) => char >= 'क' && char <= 'ह';
  const sign = (char: string | undefined) => char !== undefined && ((char >= 'ा' && char <= '्') || char === '़');
  let latin = '';
  for (let index = 0; index < chars.length; index++) {
    const char = chars[index];
    if (chars[index + 1] === '़' && nukta[char]) {
      latin += nukta[char];
      index++;
      if (!sign(chars[index + 1])) latin += 'a';
    } else if (sign(char)) {
      latin += char === '्' ? '' : 'a';
    } else {
      latin += devanagari[char] ?? char;
      if (consonant(char) && !sign(chars[index + 1])) latin += 'a';
    }
  }
  const letters = latin.toLowerCase().replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '')
    .replace(/chh|ch/g, 'c').replace(/kh|ck|q/g, 'k').replace(/gh/g, 'g').replace(/jh|z/g, 'j')
    .replace(/th/g, 't').replace(/dh/g, 'd').replace(/ph|f/g, 'f').replace(/bh/g, 'b').replace(/sh/g, 's').replace(/w/g, 'v')
    // Tamil writes k/g, t/d and p/b with one letter each: fold voiced sounds so names match across scripts.
    .replace(/g/g, 'k').replace(/d/g, 't').replace(/b/g, 'p');
  if (!letters) return '';
  return (letters[0] + letters.slice(1).replace(/[aeiou]/g, '')).replace(/(.)\1+/g, '$1');
}

/**
 * Matches a spoken name to the worker's active employers. An exact spelling wins; otherwise a
 * Hindi/English sound match is used. More than one candidate means the app must ask which one.
 */
export function matchVoiceEmployer(name: string | null, employers: Employer[]): { employer?: Employer; candidates: Employer[] } {
  if (!name?.trim()) return { candidates: [] };
  const active = employers.filter((employer) => !employer.archived);
  const spoken = normalize(name);
  const exact = active.filter((employer) => normalize(employer.name) === spoken);
  if (exact.length) return exact.length === 1 ? { employer: exact[0], candidates: exact } : { candidates: exact };
  const key = nameKey(name);
  const similar = key ? active.filter((employer) => nameKey(employer.name.replace(/\(.*?\)/g, '')) === key) : [];
  return similar.length === 1 ? { employer: similar[0], candidates: similar } : { candidates: similar };
}

export function findVoiceEmployer(name: string | null, employers: Employer[]) {
  return matchVoiceEmployer(name, employers).employer;
}

function rupees(value: number | null): string {
  return value === null ? '' : String(value);
}

export function voiceEntryFields(command: VoiceCommand, employers: Employer[], today: string): VoiceEntryFields | null {
  const kind = recordKinds[command.intent];
  if (!kind) return null;
  const work = kind === 'work' || kind === 'workAndPayment';
  const value = work ? command.wage_rupees
    : kind === 'deduction' ? command.deduction_rupees
    : kind === 'statement' ? command.stated_rupees : command.paid_rupees;

  const employer = findVoiceEmployer(command.employer_name, employers);
  return {
    kind,
    employerId: employer?.id ?? '',
    day: command.date_ref ?? today,
    month: command.period_ref ? diaryMonth(command.period_ref, today) : '',
    attendance: command.attendance ?? '',
    amount: rupees(value),
    overtime: work ? (command.overtime_hours ? overtimeFromHours(command, employer) : rupees(command.overtime_rupees)) : '',
    payment: kind === 'workAndPayment' ? rupees(command.paid_rupees) : '',
    ...(work && command.overtime_hours ? { overtimeHours: String(command.overtime_hours) } : {}),
  };
}

/**
 * Overtime said in hours, as money at double rate (Code on Wages, section 14) on the day's rate: the spoken wage, or
 * else the employer's usual rate. Empty when no rate is known, so the form asks. The worker still confirms the draft.
 */
function overtimeFromHours(command: VoiceCommand, employer: Employer | undefined): string {
  const spoken = command.wage_rupees !== null ? parsePaise(String(command.wage_rupees)) : null;
  const rate = spoken ? dailyRateForEntry(spoken, command.attendance ?? 'full', true) : employer?.rate ?? 0;
  const hoursX10 = Math.round((command.overtime_hours ?? 0) * 10);
  return rate > 0 && hoursX10 > 0 ? paiseToInput(overtimePay(rate, hoursX10)) : '';
}

/** The spoken half-day amount is the wage for that day, not a quoted daily rate. */
export function dailyRateForEntry(paise: number, attendance: Attendance, enteredDayWage: boolean) {
  return attendance === 'half' && enteredDayWage ? paise * 2 : paise;
}
