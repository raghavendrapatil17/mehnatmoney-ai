export type Language = 'hi' | 'en';

const locale = (language: Language) => language === 'hi' ? 'hi-IN' : 'en-IN';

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
