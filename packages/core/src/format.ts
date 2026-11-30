export type Language = 'hi' | 'en' | 'kn' | 'ta' | 'te' | 'mr' | 'bn';
const supported: Language[] = ['hi', 'en', 'kn', 'ta', 'te', 'mr', 'bn'];

/** Any stored or requested value as a supported language; Hindi when unknown. */
export const asLanguage = (value: unknown): Language => supported.includes(value as Language) ? value as Language : 'hi';

/** India locales, used for numbers, dates, speech recognition and spoken replies. */
export const locale = (language: Language) =>
  ({ hi: 'hi-IN', kn: 'kn-IN', en: 'en-IN', ta: 'ta-IN', te: 'te-IN', mr: 'mr-IN', bn: 'bn-IN' } as const)[language];

/** The display locale: the language's words, with 0-9 digits (Bengali and others would otherwise use their own). */
export const displayLocale = (language: Language) => locale(language) + '-u-nu-latn';

/** Formats integer paise for display. Division happens only here, for output. */
export function formatMoney(paise: number, language: Language) {
  return new Intl.NumberFormat(displayLocale(language), {
    style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

/** Formats a YYYY-MM month as words, so it reads well aloud. */
export function formatMonth(month: string, language: Language) {
  const [year, value] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(displayLocale(language), { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, value - 1, 1)));
}

/** Paise as text for an input box ("800", "800.05"), using integer maths only. */
export function paiseToInput(paise: number) {
  const rupees = Math.trunc(paise / 100);
  const rest = paise % 100;
  return rest ? `${rupees}.${String(rest).padStart(2, '0')}` : String(rupees);
}

/** Moves a YYYY-MM month forward or back. */
export function shiftMonth(month: string, delta: number) {
  const [year, value] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, value - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}
