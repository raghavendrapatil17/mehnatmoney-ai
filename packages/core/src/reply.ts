// Fixed-template replies built from recorded values. The AI never writes these.
import { t } from './i18n.ts';
import { formatMoney, formatMonth, type Language } from './format.ts';

export function balanceReply(language: Language, employer: string, balance: { pending: number; advance: number }) {
  if (balance.advance > 0) return t('replyAdvance', { employer, amount: formatMoney(balance.advance, language) });
  if (balance.pending > 0) return t('replyPending', { employer, amount: formatMoney(balance.pending, language) });
  return t('replySettled', { employer });
}

export function savedReply(language: Language, employer: string, balance: { pending: number; advance: number }) {
  return t('replySaved') + ' ' + balanceReply(language, employer, balance);
}

export function earningsReply(language: Language, month: string, amount: number, employer?: string) {
  const values = { month: formatMonth(month, language), amount: formatMoney(amount, language), employer };
  return employer ? t('replyEarningsEmployer', values) : t('replyEarnings', values);
}

export function discrepancyReply(language: Language, employer: string, month: string,
  summary: { days: number; expected: number; stated: number | null }) {
  const monthText = formatMonth(month, language);
  if (summary.stated === null) return t('replyNoStatement', { employer, month: monthText });
  const difference = summary.expected - summary.stated;
  const head = t('replyCompare', {
    employer, month: monthText, days: summary.days,
    expected: formatMoney(summary.expected, language), stated: formatMoney(summary.stated, language),
  });
  const tail = difference === 0 ? t('replyMatch')
    : t(difference > 0 ? 'replyShortfall' : 'replyHigher', { difference: formatMoney(Math.abs(difference), language) });
  return head + ' ' + tail;
}

/** "How much money do I have?": received from employers minus spent, all time, plus this month's goal if set. */
export function cashReply(language: Language, cash: { received: number; spent: number; inHand: number },
  goal?: { goal: number; saved: number }) {
  const values = { received: formatMoney(cash.received, language), spent: formatMoney(cash.spent, language) };
  const head = cash.received === 0 && cash.spent > 0 ? t('replyCashNoIncome', values)
    : cash.inHand >= 0
    ? t('replyCash', { ...values, amount: formatMoney(cash.inHand, language) })
    : t('replyCashOver', { ...values, amount: formatMoney(-cash.inHand, language) });
  if (!goal || goal.goal <= 0) return head;
  return head + ' ' + t('replyGoal', { goal: formatMoney(goal.goal, language), saved: formatMoney(Math.max(goal.saved, 0), language) });
}
