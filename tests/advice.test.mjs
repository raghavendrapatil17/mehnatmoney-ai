import assert from 'node:assert/strict';
import { test } from 'vitest';
import { demoDiaryData, sampleEmployers } from '../packages/core/src/demoLedger.ts';
import {
  advanceCleared, employerLetter, insights, monthEstimate, paymentDelay, schemeMatches, spendingTip, wageChange,
} from '../packages/core/src/advice.ts';
import { setupI18n } from '../packages/core/src/i18n.ts';
import { understand } from '../packages/core/src/ruleParser.ts';

const work = (id, day, amount = 80000, employerId = 'suresh') =>
  ({ id, employerId, kind: 'work', day, amount, work: { attendance: 'full', rate: amount, overtime: 0 } });
const pay = (id, day, amount, employerId = 'suresh') => ({ id, employerId, kind: 'payment', day, amount });
const spend = (id, day, amount, category) => ({ id, employerId: '', kind: 'expense', day, amount, category });
const profile = { name: 'Ravi', phone: '9876543210', occupation: '', voice: 'female', goal: 0 };

test('ADVICE-01 a lower daily wage than before is noticed (5% and ₹50 or more)', () => {
  const older = ['2026-09-10', '2026-09-11', '2026-09-12', '2026-10-01'].map((day, i) => work('o' + i, day, 80000));
  const recent = ['2026-11-20', '2026-11-21', '2026-11-22'].map((day, i) => work('r' + i, day, 70000));
  const data = demoDiaryData(sampleEmployers, [...older, ...recent]);
  assert.deepEqual(wageChange(data, data.employers[0], '2026-11-26'),
    { employer: data.employers[0], before: 80000, now: 70000, change: -10000 });
  const steady = demoDiaryData(sampleEmployers, [...older, ...recent.map((entry) => ({ ...entry, amount: 79000 }))]);
  assert.equal(wageChange(steady, steady.employers[0], '2026-11-26'), null);
});

test('ADVICE-02 how late an employer usually pays, oldest days cleared first', () => {
  const entries = [work('a', '2026-11-01'), work('b', '2026-11-02'), work('c', '2026-11-03'), work('d', '2026-11-04'),
    pay('p1', '2026-11-11', 160000), pay('p2', '2026-11-15', 160000)];
  const data = demoDiaryData(sampleEmployers, entries);
  // Days 1-2 cleared on the 11th (10 and 9 days), days 3-4 on the 15th (12 and 11 days): average 10.5 → 11.
  assert.deepEqual(paymentDelay(data, data.employers[0]), { employer: data.employers[0], days: 11, count: 4 });
});

test('ADVICE-03 month estimate by pace after a week, else by the last three months', () => {
  const pace = demoDiaryData(sampleEmployers, [work('a', '2026-11-02'), work('b', '2026-11-05'), work('c', '2026-11-08')]);
  assert.deepEqual(monthEstimate(pace, '2026-11-10'), { soFar: 240000, estimate: 720000, basis: 'pace' });
  const history = demoDiaryData(sampleEmployers, [work('a', '2026-10-02'), work('b', '2026-09-05', 40000)]);
  assert.deepEqual(monthEstimate(history, '2026-11-03'), { soFar: 0, estimate: 60000, basis: 'history' });
});

test('ADVICE-04 the biggest spending category, only when it matters', () => {
  const entries = [spend('a', '2026-11-01', 60000, 'food'), spend('b', '2026-11-02', 20000, 'travel'), spend('c', '2026-11-03', 20000, 'phone')];
  assert.deepEqual(spendingTip(entries, '2026-11'), { category: 'food', amount: 60000, percent: 60, total: 100000 });
  assert.equal(spendingTip([spend('a', '2026-11-01', 10000, 'food')], '2026-11'), null);
});

test('ADVICE-05 insights read as fixed sentences; advance cleared; scheme check', async () => {
  await setupI18n('en');
  const data = demoDiaryData(sampleEmployers, [work('a', '2026-11-02'), work('b', '2026-11-05'), work('c', '2026-11-08')]);
  assert.deepEqual(insights(data, '2026-11-10', 'en').map((line) => line.text),
    ['At this pace you will earn about ₹7,200 this month (so far ₹2,400).']);
  assert.equal(advanceCleared({ pending: 0, advance: 20000 }, { pending: 0, advance: 0 }), true);
  assert.equal(advanceCleared({ pending: 0, advance: 0 }, { pending: 0, advance: 0 }), false);
  assert.deepEqual(schemeMatches({ age: 30, construction90: true, income15k: true, epfoEsic: false, taxPayer: false }).map((m) => m.key),
    ['eshram', 'bocw', 'pmsym', 'pmjay']);
  assert.deepEqual(schemeMatches({ age: 45, construction90: false, income15k: true, epfoEsic: true, taxPayer: false }).map((m) => m.key), ['pmjay']);
});

test('LETTER-01 a polite letter from the records: days, total, legal date and a request', async () => {
  await setupI18n('en');
  const data = demoDiaryData(sampleEmployers, [work('a', '2026-11-02'), work('b', '2026-11-03')]);
  const letter = employerLetter(data, data.employers[0], profile, 'en', '2026-11-26');
  assert.match(letter, /^Namaste सुरेश ji,/);
  assert.match(letter, /from 2 November 2026 to 3 November 2026\. My wages for 2 days, ₹1,600 in total, are still unpaid\./);
  assert.match(letter, /were due by 2 November 2026/);
  assert.match(letter, /Please pay by 3 December 2026/);
  assert.match(letter, /Ravi, \+91 9876543210$/);
  assert.equal(employerLetter(demoDiaryData(sampleEmployers, []), sampleEmployers[0], profile, 'en', '2026-11-26'), null);
  // The on-screen letter has no WhatsApp marks; the WhatsApp copy puts days, total and pay-by date in bold.
  assert.doesNotMatch(letter, /\*/);
  const whatsapp = employerLetter(data, data.employers[0], profile, 'en', '2026-11-26', true);
  assert.match(whatsapp, /My wages for \*2\* days, \*₹1,600\* in total, are still unpaid\./);
  assert.match(whatsapp, /Please pay by \*3 December 2026\*/);
  assert.equal(whatsapp.replaceAll('*', ''), letter);
});

test('RIGHTS-01 questions about rights get a topic; entries with amounts are not mistaken for them', () => {
  const ask = (text) => understand(text, { today: '2026-11-26', employers: sampleEmployers });
  assert.deepEqual([ask('ओवरटाइम का कितना पैसा मिलना चाहिए').intent, ask('ओवरटाइम का कितना पैसा मिलना चाहिए').topic], ['GET_RIGHTS', 'overtime']);
  assert.equal(ask('मज़दूरी कब तक मिलनी चाहिए').topic, 'deadline');
  assert.equal(ask('can my employer cut my wages by law').topic, 'deductions');
  assert.equal(ask('न्यूनतम मज़दूरी कितनी है').topic, 'minimum');
  assert.equal(ask('औरत और आदमी को बराबर मज़दूरी मिलनी चाहिए क्या').topic, 'equal');
  assert.equal(ask('मज़दूरी न मिले तो शिकायत कहाँ करें').topic, 'complaint');
  assert.equal(ask('ಓವರ್‌ಟೈಮ್‌ಗೆ ಎಷ್ಟು ಹಣ ಸಿಗಬೇಕು').topic, 'overtime');
  assert.equal(ask('आज ओवरटाइम 200 रुपये').intent === 'GET_RIGHTS', false);
  assert.equal(ask('सुरेश ने 500 काटे').intent, 'RECORD_DEDUCTION');
});

test('ADVICE-06 the advance-repaid moment is added to the saved reply only when the advance reaches zero', async () => {
  const { withAdvanceCleared } = await import('../packages/core/src/advice.ts');
  await setupI18n('en');
  assert.equal(withAdvanceCleared('Saved.', 'Suresh', { pending: 0, advance: 5000 }, { pending: 0, advance: 0 }),
    'Saved. The advance from Suresh is fully repaid!');
  assert.equal(withAdvanceCleared('Saved.', 'Suresh', { pending: 0, advance: 5000 }, { pending: 0, advance: 1000 }), 'Saved.');
});
