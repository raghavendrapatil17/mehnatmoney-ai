// WhatsApp-friendly month summary (PRD P1). Plain text from fixed templates and stored values; no WhatsApp API.
import { t } from '../locales/i18n.ts';
import type { Balance, Employer, MonthRow } from './demoLedger.ts';
import { formatMoney, formatMonth, type Language } from './format.ts';

export function summaryText(language: Language, month: string, summary: { rows: MonthRow[]; total: MonthRow },
  employers: Employer[], balances: Record<string, Balance>) {
  const money = (paise: number) => formatMoney(paise, language);
  const lines = [t('shareTitle', { month: formatMonth(month, language) })];
  for (const row of summary.rows) {
    const employer = employers.find((item) => item.id === row.employerId);
    if (!employer) continue;
    const balance = balances[row.employerId] ?? { pending: 0, advance: 0 };
    lines.push(t('shareRow', {
      employer: employer.name, days: row.days, earned: money(row.earned), received: money(row.received + row.advances),
    }) + (balance.advance ? ' ' + t('shareAdvance', { amount: money(balance.advance) })
      : ' ' + t('sharePending', { amount: money(balance.pending) })));
  }
  if (!summary.rows.length) lines.push(t('shareEmpty'));
  const pending = Object.values(balances).reduce((sum, balance) => sum + balance.pending, 0);
  lines.push(t('shareTotal', { earned: money(summary.total.earned), pending: money(pending) }));
  lines.push(t('shareFooter'));
  return lines.join('\n');
}

/** Uses the phone's share sheet (WhatsApp is one tap away); otherwise copies the text. */
export async function shareSummary(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ text });
      return 'shared';
    }
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** Opens WhatsApp with the text ready to send; the worker picks the chat. */
export function whatsappLink(text: string) {
  return 'https://wa.me/?text=' + encodeURIComponent(text);
}
