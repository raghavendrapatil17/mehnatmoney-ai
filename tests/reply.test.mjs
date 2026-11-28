import assert from 'node:assert/strict';
import { test } from 'vitest';
import i18next from 'i18next';
import { setupI18n } from '../packages/core/src/i18n.ts';
import { balanceReply, discrepancyReply, earningsReply, savedReply } from '../packages/core/src/reply.ts';
import { formatMoney, formatMonth } from '../packages/core/src/format.ts';
import { employerBalance, periodSummary, sampleEntriesFor } from '../packages/core/src/demoLedger.ts';

await setupI18n('en');

test('REPLY-01 saved reply states the recorded pending amount in rupees', () => {
  assert.equal(savedReply('en', 'Ramesh', { pending: 30_000, advance: 0 }), 'Saved. Ramesh owes you ₹300.');
  assert.equal(balanceReply('en', 'A & B', { pending: 0, advance: 120_050 }),
    'You hold an advance of ₹1,200.50 from A & B.');
  assert.equal(balanceReply('en', 'Ramesh', { pending: 0, advance: 0 }), 'Nothing is pending with Ramesh.');
});

test('REPLY-02 PRD demo check: sample month gives ₹4,000 pending and ₹2,000 possible shortfall', () => {
  const month = '2026-10';
  const entries = sampleEntriesFor(month, 's');
  const employer = { id: 's', name: 'Suresh', rate: 80_000, opening: 0 };
  assert.deepEqual(employerBalance(employer, entries), { pending: 400_000, advance: 0 });
  assert.equal(discrepancyReply('en', 'Suresh', month, periodSummary(entries, month, 's')),
    'Suresh, October 2026: 25 days recorded, ₹20,000 expected, ₹18,000 stated by the employer. '
    + 'Possible shortfall ₹2,000.');
});

test('REPLY-03 higher statements, missing statements and earnings', () => {
  assert.match(discrepancyReply('en', 'A', '2026-10', { days: 1, expected: 75_000, stated: 80_000 }),
    /stated amount is ₹50 above expected\.$/);
  assert.match(discrepancyReply('en', 'A', '2026-10', { days: 1, expected: 80_000, stated: 80_000 }), /match\.$/);
  assert.equal(discrepancyReply('en', 'A', '2026-10', { days: 0, expected: 0, stated: null }),
    'There is no employer statement for A in October 2026.');
  assert.equal(earningsReply('en', '2026-11', 160_000), 'You earned ₹1,600 in November 2026.');
});

test('REPLY-04 Hindi replies use the Hindi template and the same amounts', async () => {
  await i18next.changeLanguage('hi');
  try {
    const reply = savedReply('hi', 'रमेश', { pending: 30_000, advance: 0 });
    assert.equal(reply, 'सहेज लिया। रमेश पर आपके ' + formatMoney(30_000, 'hi') + ' बाकी हैं।');
    assert.match(formatMoney(30_000, 'hi'), /₹/);
    assert.ok(discrepancyReply('hi', 'सुरेश', '2026-10', { days: 25, expected: 2_000_000, stated: 1_800_000 })
      .includes(formatMonth('2026-10', 'hi')));
  } finally {
    await i18next.changeLanguage('en');
  }
});
