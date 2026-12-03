import type { DiaryData } from './demoLedger.ts';
import { formatMoney, type Language } from './format.ts';
import { cashInHand } from './money.ts';

/** What the Android home-screen widget shows. Amounts are already formatted; null hides them. */
export type WidgetSnapshot = {
  language: Language;
  pending: string | null;
  inHand: string | null;
};

/**
 * Total pending (all employers) and money in hand, from the whole diary. With app lock on, no amounts at all, so
 * the home screen never shows money the lock is meant to protect.
 */
export function widgetSnapshot(data: DiaryData, language: Language, locked: boolean): WidgetSnapshot {
  if (locked) return { language, pending: null, inHand: null };
  const pending = Object.values(data.balances).reduce((sum, balance) => sum + balance.pending, 0);
  return { language, pending: formatMoney(pending, language), inHand: formatMoney(cashInHand(data.entries).inHand, language) };
}
