// Photo reading (items 4 and 5): the phone reads the text in a photo (ML Kit, on the device); this turns the lines
// into dates and amounts. Nothing here saves anything: each line only fills a form that the worker checks and
// confirms (rule 3). Money is integer paise, parsed from the digits as text, never through floating point (rule 1).
import type { ExpenseCategory } from './demoLedger.ts';

export type ScanKind = 'bill' | 'register' | 'slip';
export type ScanLine = { day: string | null; amount: number; text: string; category?: ExpenseCategory };

const indicDigits = /[०-९০-৯௦-௯౦-౯೦-೯]/g;
const digitBase = [0x0966, 0x09E6, 0x0BE6, 0x0C66, 0x0CE6];

/** Indian-script digits → 0-9, so a Hindi register reads the same as an English one. */
export function westernDigits(text: string) {
  return text.replace(indicDigits, (char) => {
    const code = char.codePointAt(0)!;
    const base = digitBase.find((start) => code >= start && code <= start + 9)!;
    return String(code - base);
  });
}

/** "1,250.50" → 125050 paise. Null for anything that is not a plain amount. */
export function amountToPaise(raw: string): number | null {
  const clean = raw.replace(/,/g, '');
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || 0);
  return Number.isSafeInteger(paise) && paise > 0 && paise <= 1_000_000_000 ? paise : null;
}

function validDay(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const datePattern = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/;

/** The first day-month(-year) date in a line, as YYYY-MM-DD, not in the future; a missing year is this year or last. */
export function findDay(line: string, today: string): string | null {
  const match = datePattern.exec(line);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const thisYear = Number(today.slice(0, 4));
  let year = match[3] ? Number(match[3]) : thisYear;
  if (year < 100) year += 2000;
  if (!validDay(year, month, day)) return null;
  let value = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (!match[3] && value > today) value = `${year - 1}${value.slice(4)}`;
  if (value > today || year < thisYear - 5) return null;
  return value;
}

const totalWords = /total|net|grand|amount|payable|कुल|योग|टोटल|ಒಟ್ಟು|மொத்தம்|మొత్తం|एकूण|মোট/i;
const healthWords = /medic|pharma|tablet|tab\.|capsule|syrup|clinic|hospital|दवा|मेडिकल|औषध/i;
const foodWords = /hotel|restaurant|dhaba|tea|chai|meal|thali|होटल|ढाबा|चाय/i;
const travelWords = /bus|ticket|auto|rail|train|petrol|diesel|fuel|बस|टिकट|पेट्रोल/i;
const phoneWords = /recharge|mobile|airtel|jio|vodafone|\bvi\b|bsnl|रिचार्ज/i;

/** Amounts in a line: numbers with ₹/Rs or with two decimals, or plain numbers of 2-7 digits that are not part of a date. */
function amountsIn(line: string) {
  const withoutDates = line.replace(new RegExp(datePattern.source, 'g'), ' ');
  const found: number[] = [];
  for (const match of withoutDates.matchAll(/(?:₹|rs\.?|inr|रु\.?|रुपये)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{2,7}(?:\.\d{1,2})?)(?:\s*\/-)?/gi)) {
    const paise = amountToPaise(match[1]);
    if (paise !== null) found.push(paise);
  }
  return found;
}

function guessCategory(text: string): ExpenseCategory {
  if (healthWords.test(text)) return 'health';
  if (phoneWords.test(text)) return 'phone';
  if (travelWords.test(text)) return 'travel';
  if (foodWords.test(text)) return 'food';
  return 'groceries';
}

/**
 * What the photo shows, by kind:
 * - bill: one line — the total (a line with "total", else the biggest amount), the bill's date and a likely category;
 * - slip: one line — the net or total pay and the slip's date;
 * - register: one line for each row that has both a date and an amount.
 */
export function readScan(lines: string[], kind: ScanKind, today: string): ScanLine[] {
  const rows = lines.map((line) => westernDigits(line).trim()).filter(Boolean);
  if (kind === 'register') {
    const out: ScanLine[] = [];
    for (const text of rows) {
      const day = findDay(text, today);
      const amount = amountsIn(text).at(-1);
      if (day && amount) out.push({ day, amount, text });
    }
    return out;
  }
  const firstDay = rows.map((text) => findDay(text, today)).find(Boolean) ?? null;
  // On a pay slip the net pay (after cuts) is what was paid; elsewhere the total.
  const netRows = kind === 'slip' ? rows.filter((text) => /\bnet\b|नेट|शुद्ध|निव्वळ/i.test(text)) : [];
  const totals = (netRows.length ? netRows : rows.filter((text) => totalWords.test(text))).flatMap((text) => amountsIn(text).map((amount) => ({ amount, text })));
  const all = rows.flatMap((text) => amountsIn(text).map((amount) => ({ amount, text })));
  const pick = (totals.length ? totals : all).sort((a, b) => b.amount - a.amount)[0];
  if (!pick) return [];
  const line: ScanLine = { day: firstDay, amount: pick.amount, text: pick.text };
  if (kind === 'bill') line.category = guessCategory(rows.join(' '));
  return [line];
}

/** Paise as the text a form field expects ("1250.5" → "1250.50"; whole rupees without decimals). */
export function paiseToField(paise: number) {
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  return rest ? `${rupees}.${String(rest).padStart(2, '0')}` : String(rupees);
}
