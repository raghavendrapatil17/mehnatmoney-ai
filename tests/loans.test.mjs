import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildLoan, knownParty, loanBalances, totalOwed } from '../packages/core/src/loans.ts';
import { cashInHand, savingsProgress, spendingSummary } from '../packages/core/src/money.ts';
import { demoDiaryData, sampleEmployers } from '../packages/core/src/demoLedger.ts';
import { backupPayload, checkPayload, planRestore } from '../packages/core/src/backup.ts';
import { entryArgs } from '../packages/core/src/diaryApi.ts';

const today = '2026-12-06';
let n = 0;
const newId = () => 'id-' + (++n);
const loan = (kind, party, amount, day = '2026-12-01', extra = {}) => ({ id: newId(), employerId: '', kind, day, amount, party, ...extra });

test('LOAN-01 the form makes one draft in whole paise; a name is required and dates follow the diary rules', () => {
  const draft = buildLoan({ party: '  Kirana   Shop ', amount: '1250.50', day: '2026-12-05', repay: false, today, voice: true, newId });
  assert.deepEqual(draft, { id: draft.id, employerId: '', kind: 'borrow', day: '2026-12-05', amount: 125050, party: 'Kirana Shop', source: 'voice' });
  assert.equal(buildLoan({ party: 'Raju', amount: '300', day: today, repay: true, today, voice: false, newId }).kind, 'repay');
  assert.equal(buildLoan({ party: '', amount: '300', day: today, repay: false, today, voice: false, newId }), 'name');
  assert.equal(buildLoan({ party: '9876543210', amount: '300', day: today, repay: false, today, voice: false, newId }), 'name');
  for (const amount of ['0', '', '-5', '10000001', 'abc']) {
    assert.equal(buildLoan({ party: 'Raju', amount, day: today, repay: false, today, voice: false, newId }), 'invalid', amount);
  }
  assert.equal(buildLoan({ party: 'Raju', amount: '300', day: '2026-12-07', repay: false, today, voice: false, newId }), 'invalid');
});

test('LOAN-02 what is owed per person: borrowed minus paid back, same name in any spacing or case, largest first', () => {
  const entries = [
    loan('borrow', 'Kirana Shop', 300000), loan('repay', 'kirana  shop', 100000, '2026-12-04'),
    loan('borrow', 'Raju', 50000), loan('repay', 'Raju', 70000, '2026-12-03'),
    loan('borrow', 'Seth', 900000, '2026-12-02', { voided: true }), loan('borrow', 'Sample', 10000, '2026-12-02', { sample: true }),
    { id: newId(), employerId: '', kind: 'expense', day: '2026-12-01', amount: 5000, category: 'food' },
  ];
  assert.deepEqual(loanBalances(entries), [
    { party: 'Kirana Shop', borrowed: 300000, repaid: 100000, owed: 200000, last: '2026-12-04' },
    { party: 'Raju', borrowed: 50000, repaid: 70000, owed: -20000, last: '2026-12-03' },
  ]);
  // Paying back more than borrowed is not owed to anyone.
  assert.equal(totalOwed(entries), 200000);
  assert.equal(knownParty('KIRANA shop', entries), 'Kirana Shop');
  assert.equal(knownParty(' Ravi ', entries), 'Ravi');
  assert.equal(knownParty(null, entries), '');
});

test('LOAN-03 udhaar changes cash in hand only: never wages, spending, savings or what an employer owes', () => {
  const employer = sampleEmployers[0];
  const entries = [
    { id: 'p', employerId: employer.id, kind: 'payment', day: '2026-12-01', amount: 100000 },
    { id: 's', employerId: '', kind: 'expense', day: '2026-12-01', amount: 20000, category: 'food' },
    loan('borrow', 'Raju', 50000), loan('repay', 'Raju', 10000, '2026-12-02'),
  ];
  assert.deepEqual(cashInHand(entries), { received: 100000, spent: 20000, inHand: 120000 });
  assert.equal(spendingSummary(entries, '2026-12').total, 20000);
  assert.equal(savingsProgress(entries, '2026-12', 100000).saved, 80000);
  const withLoans = demoDiaryData(sampleEmployers, entries);
  const without = demoDiaryData(sampleEmployers, entries.slice(0, 2));
  assert.deepEqual(withLoans.balances, without.balances);
});

test('LOAN-04 a loan is saved with save_entry as RECORD_BORROW / RECORD_REPAY with the person, never an employer', () => {
  const borrow = entryArgs({ id: 'k1', employerId: '', kind: 'borrow', day: '2026-12-01', amount: 50000, party: 'Raju', source: 'voice' });
  assert.equal(borrow.p_intent, 'RECORD_BORROW');
  assert.equal(borrow.p_idempotency_key, 'k1');
  assert.deepEqual(borrow.p_expense, { expense_date: '2026-12-01', category: 'loan', amount_paise: 50000, party: 'Raju' });
  assert.equal(entryArgs({ id: 'k2', employerId: '', kind: 'repay', day: '2026-12-01', amount: 100, party: 'Raju', source: 'tap' }).p_intent, 'RECORD_REPAY');
});

test('LOAN-05 backups keep udhaar and money added; a loan without a name, or a name on other money, is refused', () => {
  const entries = [loan('borrow', 'Raju', 50000), { id: 'i', employerId: '', kind: 'income', day: '2026-12-01', amount: 20000, category: 'family' }];
  const payload = JSON.parse(JSON.stringify(backupPayload(demoDiaryData(sampleEmployers, entries), { members: [], entries: [] }, today)));
  assert.doesNotThrow(() => checkPayload(payload));
  const back = payload.entries.find((entry) => entry.kind === 'borrow');
  assert.equal(back.party, 'Raju');
  assert.throws(() => checkPayload({ ...payload, entries: [{ ...back, party: undefined }] }));
  assert.throws(() => checkPayload({ ...payload, entries: [{ ...back, party: '  ' }] }));
  assert.throws(() => checkPayload({ ...payload, entries: [{ ...back, party: 'x'.repeat(81) }] }));
  assert.throws(() => checkPayload({ ...payload, entries: [{ ...payload.entries.find((entry) => entry.kind === 'income'), party: 'Raju' }] }));
  const plan = planRestore(payload, demoDiaryData(sampleEmployers, []), { members: [], entries: [] }, 'acct');
  assert.equal(plan.drafts.find((draft) => draft.kind === 'borrow').party, 'Raju');
});

test('PHOTO-01 a work photo name is one employer and one day, and can never leave the photo folder', async () => {
  const { workPhotoName } = await import('../packages/core/src/photos.ts');
  assert.equal(workPhotoName('9b2f1c3e-1d2a-4c5b-8e9f-0a1b2c3d4e5f', '2026-12-05'), '9b2f1c3e-1d2a-4c5b-8e9f-0a1b2c3d4e5f_2026-12-05.jpg');
  assert.equal(workPhotoName('suresh', '2026-12-05'), 'suresh_2026-12-05.jpg');
  for (const [id, day] of [['../x', '2026-12-05'], ['a/b', '2026-12-05'], ['', '2026-12-05'], ['x', '2026-12-5'], ['x', '../2026']]) {
    assert.equal(workPhotoName(id, day), null, id + ' ' + day);
  }
});

test('LOAN-06 history finds udhaar by the person\'s name and by type', async () => {
  const { filterHistory } = await import('../packages/core/src/money.ts');
  const entries = [loan('borrow', 'Kirana Shop', 50000), loan('repay', 'Raju', 1000), { id: 'w', employerId: sampleEmployers[0].id, kind: 'payment', day: '2026-12-01', amount: 70000 }];
  const data = demoDiaryData(sampleEmployers, entries);
  assert.deepEqual(filterHistory(data, { text: 'kirana' }).entries.map((entry) => entry.party), ['Kirana Shop']);
  assert.deepEqual(filterHistory(data, { kind: 'repay' }).entries.map((entry) => entry.party), ['Raju']);
});

test('LOAN-07 goods taken on credit are owed but never cash in hand; paying the shop back is cash out', () => {
  const draft = buildLoan({ party: 'Kirana', amount: '2000', day: today, repay: false, goods: true, today, voice: false, newId });
  assert.equal(draft.goods, true);
  // A repayment is never goods, whatever the form says.
  assert.equal(buildLoan({ party: 'Kirana', amount: '500', day: today, repay: true, goods: true, today, voice: false, newId }).goods, undefined);
  const entries = [
    { id: 'p', employerId: sampleEmployers[0].id, kind: 'payment', day: '2026-12-01', amount: 100000 },
    loan('borrow', 'Kirana', 200000, '2026-12-01', { goods: true }), loan('borrow', 'Raju', 30000),
    loan('repay', 'Kirana', 50000, '2026-12-02'),
  ];
  // ₹1,000 received + ₹300 cash udhaar − ₹500 paid to the shop; the ₹2,000 of groceries never was cash.
  assert.equal(cashInHand(entries).inHand, 80000);
  assert.equal(totalOwed(entries), 180000);
  assert.deepEqual(entryArgs({ ...draft, id: 'g' }).p_expense, { expense_date: today, category: 'loan', amount_paise: 200000, party: 'Kirana', goods: true });
});

test('LOAN-08 backups keep goods on credit; goods on anything but udhaar taken is refused', () => {
  const entries = [loan('borrow', 'Kirana', 200000, '2026-12-01', { goods: true }), loan('repay', 'Kirana', 1000)];
  const payload = JSON.parse(JSON.stringify(backupPayload(demoDiaryData(sampleEmployers, entries), { members: [], entries: [] }, today)));
  assert.doesNotThrow(() => checkPayload(payload));
  assert.equal(payload.entries.find((entry) => entry.kind === 'borrow').goods, true);
  const repay = payload.entries.find((entry) => entry.kind === 'repay');
  assert.throws(() => checkPayload({ ...payload, entries: [{ ...repay, goods: true }] }));
  assert.throws(() => checkPayload({ ...payload, entries: [{ ...payload.entries[0], goods: 'yes' }] }));
  const plan = planRestore(payload, demoDiaryData(sampleEmployers, []), { members: [], entries: [] }, 'acct');
  assert.equal(plan.drafts.find((draft) => draft.kind === 'borrow').goods, true);
});
