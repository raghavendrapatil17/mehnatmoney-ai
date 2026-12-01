import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cleanPhone, demoDiaryData, sampleEmployers } from '../packages/core/src/demoLedger.ts';
import { buildSpend, cashInHand, savingsProgress, spendingSummary, workCalendar } from '../packages/core/src/money.ts';
import { cashReply } from '../packages/core/src/reply.ts';
import { setupI18n } from '../packages/core/src/i18n.ts';
import { understand } from '../packages/core/src/ruleParser.ts';

const pay = (id, day, amount, kind = 'payment') => ({ id, employerId: 'suresh', kind, day, amount });
const spend = (id, day, amount, category) => ({ id, employerId: '', kind: 'expense', day, amount, category });
const work = (id, day, amount, attendance = 'full') =>
  ({ id, employerId: 'suresh', kind: 'work', day, amount, work: { attendance, rate: 80000, overtime: 0 } });

test('CASH-01 employer gave 500, spent 200 on groceries: 300 in hand (integer paise)', () => {
  const entries = [pay('p', '2026-11-20', 50000), spend('s', '2026-11-20', 20000, 'groceries')];
  assert.deepEqual(cashInHand(entries), { received: 50000, spent: 20000, inHand: 30000 });
});

test('CASH-02 advances count as money received; cancelled entries and work do not count', () => {
  const entries = [pay('a', '2026-11-01', 100000, 'advance'), work('w', '2026-11-02', 80000),
    { ...spend('x', '2026-11-03', 99900, 'food'), voided: true }, spend('s', '2026-11-03', 33333, 'food')];
  assert.deepEqual(cashInHand(entries), { received: 100000, spent: 33333, inHand: 66667 });
});

test('CASH-03 spending more than received is shown as an overspend, never as a negative amount', async () => {
  await setupI18n('en');
  const reply = cashReply('en', cashInHand([pay('p', '2026-11-01', 10000), spend('s', '2026-11-01', 25000, 'rent')]));
  assert.equal(reply, 'You have spent ₹150 more than you received. Received ₹100, spent ₹250.');
  assert.equal(cashReply('en', { received: 50000, spent: 20000, inHand: 30000 }, { goal: 200000, saved: 30000 }),
    'You should have ₹300 in hand. You received ₹500 and spent ₹200. Your goal this month is ₹2,000; you have saved ₹300.');
});

test('CASH-04 Hindi and Kannada replies', async () => {
  await setupI18n('hi');
  assert.equal(cashReply('hi', { received: 50000, spent: 20000, inHand: 30000 }),
    'आपके हाथ में ₹300 होने चाहिए। आपको ₹500 मिले और ₹200 खर्च हुए।');
  await setupI18n('kn');
  assert.match(cashReply('kn', { received: 50000, spent: 20000, inHand: 30000 }), /₹300/);
  await setupI18n('en');
});

test('SPEND-01 spending by category in one month, largest first', () => {
  const entries = [spend('a', '2026-11-01', 5000, 'food'), spend('b', '2026-11-02', 20000, 'groceries'),
    spend('c', '2026-11-03', 3000, 'food'), spend('d', '2026-10-30', 99900, 'rent')];
  assert.deepEqual(spendingSummary(entries, '2026-11'), { total: 28000, byCategory: [['groceries', 20000], ['food', 8000]] });
});

test('SPEND-02 the spending form: paise parsed once; bad amount, category or future date refused', () => {
  const base = { today: '2026-11-26', voice: false, newId: () => 'id-1' };
  assert.deepEqual(buildSpend({ ...base, amount: '199.50', category: 'phone', day: '2026-11-26' }),
    { id: 'id-1', employerId: '', kind: 'expense', day: '2026-11-26', amount: 19950, category: 'phone', source: 'tap' });
  assert.equal(buildSpend({ ...base, amount: '', category: 'phone', day: '2026-11-26' }), 'invalid');
  assert.equal(buildSpend({ ...base, amount: '0', category: 'phone', day: '2026-11-26' }), 'invalid');
  assert.equal(buildSpend({ ...base, amount: '10', category: 'lottery', day: '2026-11-26' }), 'invalid');
  assert.equal(buildSpend({ ...base, amount: '10', category: 'food', day: '2026-11-27' }), 'invalid');
  assert.equal(buildSpend({ ...base, amount: '10', category: '', day: '2026-11-26' }).category, 'other');
});

test('GOAL-01 savings goal: saved is this month received minus spent, percent capped at 100', () => {
  const entries = [pay('p', '2026-11-05', 500000), spend('s', '2026-11-06', 200000, 'rent'), pay('old', '2026-10-05', 900000)];
  assert.deepEqual(savingsProgress(entries, '2026-11', 200000),
    { received: 500000, spent: 200000, saved: 300000, goal: 200000, percent: 100, reached: true, left: 0 });
  assert.equal(savingsProgress(entries, '2026-11', 600000).percent, 50);
  assert.equal(savingsProgress([spend('s', '2026-11-06', 100, 'food')], '2026-11', 1000).percent, 0);
  assert.equal(savingsProgress(entries, '2026-11', 0).percent, 0);
});

test('CAL-01 work calendar: attendance per day, unpaid days and paid days', () => {
  const entries = [work('a', '2026-11-01', 80000), work('b', '2026-11-02', 40000, 'half'),
    work('c', '2026-11-03', 0, 'absent'), pay('p', '2026-11-03', 80000)];
  const days = workCalendar(demoDiaryData(sampleEmployers, entries), '2026-11');
  assert.equal(days.length, 30);
  assert.deepEqual(days.slice(0, 4).map((day) => [day.day, day.attendance, day.unpaid, day.paid]), [
    ['2026-11-01', 'full', false, false], ['2026-11-02', 'half', true, false],
    ['2026-11-03', 'absent', false, true], ['2026-11-04', null, false, false],
  ]);
  assert.equal(workCalendar(demoDiaryData(sampleEmployers, entries), '2026-11', 'ramesh').every((day) => !day.attendance), true);
});

test('PHONE-01 a 10-digit Indian mobile, with +91, 0, spaces or dashes removed', () => {
  assert.equal(cleanPhone('98765 43210'), '9876543210');
  assert.equal(cleanPhone('+91-98765-43210'), '9876543210');
  assert.equal(cleanPhone('09876543210'), '9876543210');
  assert.equal(cleanPhone('12345'), null);
  assert.equal(cleanPhone('5876543210'), null);
});

test('PARSE-SPEND spoken spending becomes a dated draft, and the cash question is understood', () => {
  const spoken = understand('आज नाश्ते पर 50 रुपये खर्च किए', { today: '2026-11-26' });
  assert.deepEqual([spoken.intent, spoken.spent_rupees, spoken.category, spoken.date_ref], ['RECORD_EXPENSE', 50, 'food', '2026-11-26']);
  assert.equal(understand('मेरे पास कितने पैसे हैं', { today: '2026-11-26' }).intent, 'GET_CASH');
});

test('VOICE-PICK a female or male voice for the language; pitch moves when the device has only one', async () => {
  const { pickVoice } = await import('../packages/core/src/voices.ts');
  const voices = [
    { id: 'a', name: 'Microsoft Swara - Hindi (India)', language: 'hi-IN' },
    { id: 'b', name: 'Microsoft Madhur - Hindi (India)', language: 'hi-IN' },
    { id: 'c', name: 'Google UK English Male', language: 'en-GB' },
    { id: 'd', name: 'hi-in-x-hid-local', language: 'hi_IN' },
  ];
  assert.deepEqual(pickVoice(voices, 'hi', 'female'), { id: 'a', pitch: 1, matched: true });
  assert.deepEqual(pickVoice(voices, 'hi', 'male'), { id: 'b', pitch: 1, matched: true });
  assert.deepEqual(pickVoice([{ id: 'k', name: 'Kannada', language: 'kn-IN' }], 'kn', 'male'), { id: 'k', pitch: 0.7, matched: false });
  assert.equal(pickVoice(voices, 'kn', 'female'), null);
});

test('PRIVACY-01 phone typing, ID numbers in names, CSV export safe from formulas', async () => {
  const { typedPhone, validName } = await import('../packages/core/src/demoLedger.ts');
  const { exportCsv, looksLikeId, rupeesText } = await import('../packages/core/src/privacy.ts');
  assert.equal(typedPhone('+91 98765 43210'), '9876543210');
  assert.equal(typedPhone('098765-43210'), '9876543210');
  assert.equal(typedPhone('98765abc4321099'), '9876543210');
  assert.equal(validName('Ravi'), true);
  assert.equal(validName('रवि'), true);
  assert.equal(validName('R'), false);
  assert.equal(validName('Ravi 1234 5678 9012'), false);
  assert.equal(looksLikeId('Suresh 9876543210'), true);
  assert.equal(looksLikeId('Suresh site 2'), false);
  assert.equal(rupeesText(150050), '1500.50');
  assert.equal(rupeesText(5), '0.05');
  await setupI18n('en');
  const csv = exportCsv({ employers: [{ id: 'e', name: '=HYPERLINK("x")', rate: 80000, opening: 0 }],
    entries: [{ id: 'a', employerId: 'e', kind: 'work', day: '2026-11-01', amount: 80000, work: { attendance: 'full', rate: 80000, overtime: 0 } }],
    balances: {}, dues: [], profile: { name: 'Ravi', phone: '9876543210', occupation: '', voice: 'female', goal: 0 } }, 'en');
  assert.match(csv, /"2026-11-01","Work","'=HYPERLINK\(""x""\)","800.00","Full day",""/);
  assert.match(csv, /"Ravi","9876543210"/);
  assert.equal(cashReply('en', { received: 0, spent: 50000, inHand: -50000 }), 'You have recorded ₹500 spent and no money received yet.');
});

test('VAULT-UTF8 every script survives the round trip used to seal data on the phone', async () => {
  const { utf8Decode, utf8Encode } = await import('../packages/core/src/utf8.ts');
  const text = '{"name":"रमेश ರಮೇಶ್ ரமேஷ் రమేష్ রমেশ","amount":80000,"note":"₹ 😊"}';
  assert.deepEqual(Array.from(utf8Encode(text)), Array.from(new TextEncoder().encode(text)));
  assert.equal(utf8Decode(utf8Encode(text)), text);
  assert.equal(utf8Decode(new TextEncoder().encode(text)), text);
});

test('OUTBOX-01 a refused upload stays on the phone but out of every balance; a batch counts once it is queued', async () => {
  const { applyOutbox, failedItems, waitingItems, outboxKey } = await import('../packages/core/src/insights.ts');
  const { demoDiaryData, sampleEmployers } = await import('../packages/core/src/demoLedger.ts');
  const draft = (id, amount) => ({ id, employerId: 'suresh', kind: 'work', day: '2026-11-20', amount, work: { attendance: 'full', rate: amount, overtime: 0 } });
  const outbox = [
    { type: 'entry', draft: draft('a', 80000), failed: true },
    { type: 'batch', drafts: [draft('b', 50000), draft('c', 30000)] },
  ];
  const data = applyOutbox(demoDiaryData(sampleEmployers, []), outbox);
  assert.equal(data.balances.suresh.pending, 80000);
  assert.deepEqual(data.entries.map((entry) => entry.id), ['b', 'c']);
  assert.deepEqual(failedItems(outbox).map(outboxKey), ['a']);
  assert.deepEqual(waitingItems(outbox).map(outboxKey), ['b']);
});

test('BREAKDOWN-01 the parts behind a balance add up to exactly what is pending or held', async () => {
  const { balanceBreakdown } = await import('../packages/core/src/money.ts');
  const { demoDiaryData } = await import('../packages/core/src/demoLedger.ts');
  const employers = [{ id: 'r', name: 'Ramesh', rate: 80000, opening: 20000 }];
  const entries = [
    { id: 'w1', employerId: 'r', kind: 'work', day: '2026-11-01', amount: 80000 },
    { id: 'w2', employerId: 'r', kind: 'work', day: '2026-11-02', amount: 40000 },
    { id: 'p1', employerId: 'r', kind: 'payment', day: '2026-11-03', amount: 50000 },
    { id: 'a1', employerId: 'r', kind: 'advance', day: '2026-11-03', amount: 10000 },
    { id: 'd1', employerId: 'r', kind: 'deduction', day: '2026-11-04', amount: 5000 },
    { id: 'x', employerId: 'r', kind: 'payment', day: '2026-11-05', amount: 99999, voided: true },
    { id: 's', employerId: 'r', kind: 'statement', day: '2026-11-01', amount: 500000 },
  ];
  const data = demoDiaryData(employers, entries);
  const parts = balanceBreakdown(data, 'r');
  assert.deepEqual(parts, { opening: 20000, earned: 120000, workDays: 2, paid: 50000, payments: 1, advances: 10000, advanceCount: 1,
    deducted: 5000, deductions: 1, balance: 75000, pending: 75000, advanceHeld: 0 });
  assert.equal(parts.pending, data.balances.r.pending);
  const held = demoDiaryData(employers, [...entries, { id: 'p2', employerId: 'r', kind: 'payment', day: '2026-11-06', amount: 100000 }]);
  assert.equal(balanceBreakdown(held, 'r').advanceHeld, held.balances.r.advance);
});

test('HISTORY-01 history filters by employer, type, dates and text; cancelled entries only when asked', async () => {
  const { filterHistory } = await import('../packages/core/src/money.ts');
  const { demoDiaryData, sampleEmployers } = await import('../packages/core/src/demoLedger.ts');
  const entries = [
    { id: '1', employerId: 'suresh', kind: 'work', day: '2026-11-01', amount: 80000 },
    { id: '2', employerId: 'ramesh', kind: 'payment', day: '2026-11-05', amount: 50000 },
    { id: '3', employerId: 'suresh', kind: 'payment', day: '2026-11-10', amount: 30000 },
    { id: '4', employerId: 'suresh', kind: 'payment', day: '2026-11-11', amount: 70000, voided: true },
  ];
  const data = demoDiaryData(sampleEmployers, entries);
  const ids = (filter) => filterHistory(data, filter).entries.map((entry) => entry.id);
  assert.deepEqual(ids({}), ['3', '2', '1']);
  assert.deepEqual(ids({ employerId: 'suresh', kind: 'payment' }), ['3']);
  assert.deepEqual(ids({ from: '2026-11-02', to: '2026-11-09' }), ['2']);
  assert.deepEqual(ids({ text: 'रमेश' }), ['2']);
  assert.deepEqual(ids({ text: '₹800' }), ['1']);
  assert.deepEqual(ids({ showCancelled: true, kind: 'payment' }), ['4', '3', '2']);
  assert.equal(filterHistory(data, { showCancelled: true }).total, 160000);
});
