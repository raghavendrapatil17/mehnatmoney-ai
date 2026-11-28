// Friendly dates for people who do not read ISO dates: "आज", "कल", "5 नवंबर". Asia/Kolkata calendar days.
import { t } from './i18n.ts';
import { daysBetween, todayInKolkata } from './demoLedger.ts';
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import type { Language } from './format.ts';

const locale = (language: Language) => language === 'hi' ? 'hi-IN' : 'en-IN';

export function formatDay(day: string, language: Language, today = todayInKolkata()) {
  const gap = daysBetween(day, today);
  if (gap === 0) return t('today');
  if (gap === 1) return t('yesterday');
  const date = new Date(day + 'T00:00:00Z');
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(locale(language), {
    day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric', timeZone: 'UTC',
  }).format(date);
}

/** "22 days ago" for the overdue note; today and yesterday read as words. */
export function waitingFor(day: string, today = todayInKolkata()) {
  const gap = daysBetween(day, today);
  if (gap <= 0) return t('today');
  if (gap === 1) return t('yesterday');
  return t('daysAgo', { count: gap });
}

/** "5/11" or "5-11" → that day this year, or last year if it would be in the future. Asia/Kolkata dates. */
export function parseDayMonth(text: string, today: string): string | null {
  const found = /^\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*$/.exec(text);
  if (!found) return null;
  const [day, month] = [Number(found[1]), Number(found[2])];
  const pad = (value: number) => String(value).padStart(2, '0');
  let year = Number(today.slice(0, 4));
  let candidate = `${year}-${pad(month)}-${pad(day)}`;
  if (candidate > today) candidate = `${--year}-${pad(month)}-${pad(day)}`;
  return diaryDate(candidate, today);
}
