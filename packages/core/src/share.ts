// WhatsApp-friendly month summary (PRD P1). Plain text from fixed templates and stored values; no WhatsApp API.
import { t } from './i18n.ts';
import type { Balance, Employer, MonthRow } from './demoLedger.ts';
import { formatMoney, formatMonth, type Language } from './format.ts';
import { formatDay } from './dates.ts';

/** WhatsApp bold. Only put around a whole value that has a space or punctuation on each side in every language. */
export const bold = (value: string | number) => '*' + value + '*';

export function summaryText(language: Language, month: string, summary: { rows: MonthRow[]; total: MonthRow },
  employers: Employer[], balances: Record<string, Balance>) {
  const money = (paise: number) => formatMoney(paise, language);
  // WhatsApp formatting: *bold* for the title, names and amounts still owed, _italic_ for the note.
  const lines = ['*📒 ' + t('shareTitle', { month: formatMonth(month, language) }) + '*', ''];
  for (const row of summary.rows) {
    const employer = employers.find((item) => item.id === row.employerId);
    if (!employer) continue;
    const balance = balances[row.employerId] ?? { pending: 0, advance: 0 };
    lines.push('• ' + t('shareRow', {
      employer: '*' + employer.name + '*', days: row.days, earned: money(row.earned), received: money(row.received + row.advances),
    }));
    lines.push('   ' + (balance.advance ? t('shareAdvance', { amount: money(balance.advance) })
      : t('sharePending', { amount: '*' + money(balance.pending) + '*' })));
  }
  if (!summary.rows.length) lines.push(t('shareEmpty'));
  const pending = Object.values(balances).reduce((sum, balance) => sum + balance.pending, 0);
  lines.push('━━━━━━━━━━');
  lines.push('*' + t('shareTotal', { earned: money(summary.total.earned), pending: money(pending) }) + '*');
  lines.push('', '_' + t('shareFooter') + '_');
  return lines.join('\n');
}

/** The message with an employer's work-day check link: the employer and dates in bold, the link left plain. */
export function checkShareMessage(language: Language, employer: string, from: string, to: string, link: string, today: string) {
  return t('checkShareText', {
    employer: bold(employer), from: bold(formatDay(from, language, today)), to: bold(formatDay(to, language, today)), link,
  });
}

/** Opens WhatsApp with the text ready to send; the worker picks the chat. */
export function whatsappLink(text: string, phone?: string) {
  // With the employer's 10-digit number, WhatsApp opens their chat directly.
  return 'https://wa.me/' + (phone && /^[6-9]\d{9}$/.test(phone) ? '91' + phone : '') + '?text=' + encodeURIComponent(text);
}
