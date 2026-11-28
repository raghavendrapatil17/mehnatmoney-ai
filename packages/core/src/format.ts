export type Language = 'hi' | 'en' | 'kn';

/** Any stored or requested value as a supported language; Hindi when unknown. */
export const asLanguage = (value: unknown): Language => value === 'en' || value === 'kn' ? value : 'hi';

/** India locales: Hindi, Kannada, Indian English. */
export const locale = (language: Language) => ({ hi: 'hi-IN', kn: 'kn-IN', en: 'en-IN' } as const)[language];

/** Formats integer paise for display. Division happens only here, for output. */
export function formatMoney(paise: number, language: Language) {
  return new Intl.NumberFormat(locale(language), {
    style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

/** Formats a YYYY-MM month as words, so it reads well aloud. */
export function formatMonth(month: string, language: Language) {
  const [year, value] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(locale(language), { month: 'long', year: 'numeric', timeZone: 'UTC' })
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
