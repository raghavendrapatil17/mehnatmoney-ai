import assert from 'node:assert/strict';
import { test } from 'vitest';
import { demoDiaryData, sampleEmployers, sampleEntries } from '../packages/core/src/demoLedger.ts';
import { formatMoney } from '../packages/core/src/format.ts';
import { cashInHand } from '../packages/core/src/money.ts';
import { widgetSnapshot } from '../packages/core/src/widget.ts';

test('WIDGET-01 shows total pending across employers and money in hand, in the chosen language', () => {
  const data = demoDiaryData(sampleEmployers, sampleEntries);
  const pending = Object.values(data.balances).reduce((sum, balance) => sum + balance.pending, 0);
  assert.ok(Number.isInteger(pending));
  assert.deepEqual(widgetSnapshot(data, 'en', false), {
    language: 'en', pending: formatMoney(pending, 'en'), inHand: formatMoney(cashInHand(data.entries).inHand, 'en'),
  });
  assert.equal(widgetSnapshot(data, 'hi', false).language, 'hi');
});

test('WIDGET-02 with app lock on, no amounts reach the home screen', () => {
  assert.deepEqual(widgetSnapshot(demoDiaryData(sampleEmployers, sampleEntries), 'hi', true), { language: 'hi', pending: null, inHand: null });
});
