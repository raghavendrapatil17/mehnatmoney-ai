import assert from 'node:assert/strict';
import { test } from 'vitest';
import { demoDiaryData, sampleEmployers } from '../packages/core/src/demoLedger.ts';
import { cashInHand } from '../packages/core/src/money.ts';
import { understand } from '../packages/core/src/ruleParser.ts';

const options = { today: '2026-12-02', employers: sampleEmployers };
const said = (text) => {
  const c = understand(text, options);
  return [c.intent, c.paid_rupees ?? c.spent_rupees ?? null, c.category ?? null];
};

test('CASH-01 money added that is not from an employer: deposited, from home, or already in hand', () => {
  assert.deepEqual(said('मैंने 2000 रुपये जमा किए'), ['RECORD_INCOME', 2000, 'other']);
  assert.deepEqual(said('घर से 2000 रुपये मिले'), ['RECORD_INCOME', 2000, 'family']);
  assert.deepEqual(said('मेरे पास 2000 रुपये हैं'), ['RECORD_INCOME', 2000, 'other']);
  assert.deepEqual(said('I have 2000 rupees'), ['RECORD_INCOME', 2000, 'other']);
  // A named employer paying is still a wage payment, and questions are still questions.
  assert.deepEqual(said('सुरेश ने 2000 रुपये दिए'), ['RECORD_PAYMENT', 2000, null]);
  assert.equal(understand('मेरे पास कितने पैसे हैं', options).intent, 'GET_CASH');
});

test('CASH-02 spending said without "kharch" is understood, with the right kind', () => {
  assert.deepEqual(said('आज 200 की दवाई ली'), ['RECORD_EXPENSE', 200, 'health']);
  assert.deepEqual(said('500 का खाना खाया'), ['RECORD_EXPENSE', 500, 'food']);
  assert.deepEqual(said('bus ka kiraya 50'), ['RECORD_EXPENSE', 50, 'travel']);
  assert.deepEqual(said('कमरे का किराया 3000 दिया'), ['RECORD_EXPENSE', 3000, 'rent']);
  assert.deepEqual(said('घर पर 1000 भेजे'), ['RECORD_EXPENSE', 1000, 'family']);
});

test('CASH-03 the example: 2000 in, 200 medicine, 500 food leaves 1300 in hand, from any source of money', () => {
  const day = '2026-12-02';
  const fromEmployer = [{ id: 'p', employerId: 'suresh', kind: 'payment', day, amount: 200000 }];
  const added = [{ id: 'a', employerId: '', kind: 'income', day, amount: 200000, category: 'other' }];
  const spent = [{ id: 'm', employerId: '', kind: 'expense', day, amount: 20000, category: 'health' },
    { id: 'f', employerId: '', kind: 'expense', day, amount: 50000, category: 'food' }];
  assert.deepEqual(cashInHand([...fromEmployer, ...spent]), { received: 200000, spent: 70000, inHand: 130000 });
  assert.deepEqual(cashInHand([...added, ...spent]), { received: 200000, spent: 70000, inHand: 130000 });
  // Money added never changes what an employer owes.
  const data = demoDiaryData(sampleEmployers, [...added, ...spent]);
  assert.deepEqual(data.balances.suresh, { pending: 0, advance: 0 });
  // Spending more than you have shows a negative amount in hand, not a wrong positive one.
  assert.equal(cashInHand([...added, { id: 'x', employerId: '', kind: 'expense', day, amount: 250000, category: 'rent' }]).inHand, -50000);
});

test('CASH-04 the form builds money added; hear my diary reads money in hand, what is owed and today', async () => {
  const { buildSpend, diaryReadout, workCalendar } = await import('../packages/core/src/money.ts');
  const { setupI18n } = await import('../packages/core/src/i18n.ts');
  await setupI18n('en');
  const draft = buildSpend({ amount: '2000', category: 'family', day: '2026-12-02', income: true, today: '2026-12-02', voice: false, newId: () => 'x' });
  assert.deepEqual([draft.kind, draft.amount, draft.category], ['income', 200000, 'family']);
  assert.equal(buildSpend({ amount: '2000', category: 'food', day: '2026-12-02', income: true, today: '2026-12-02', voice: false, newId: () => 'x' }), 'invalid');
  const entries = [{ id: 'w', employerId: 'suresh', kind: 'work', day: '2026-12-02', amount: 80000 },
    { id: 'a', employerId: '', kind: 'income', day: '2026-12-01', amount: 200000, category: 'other' },
    { id: 'm', employerId: '', kind: 'expense', day: '2026-12-01', amount: 70000, category: 'health' }];
  const data = { ...demoDiaryData(sampleEmployers, entries), noWork: [{ day: '2026-12-01', reason: 'rain' }] };
  assert.equal(diaryReadout(data, '2026-12-02', 'en'),
    'You have ₹1,300 in hand. Employers owe you ₹800 in all (1). The most is from सुरेश: ₹800. Today you worked for सुरेश.');
  const december = workCalendar(data, '2026-12');
  assert.deepEqual([december[0].noWork, december[0].paid, december[1].noWork], ['rain', false, null]);
});
