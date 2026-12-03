import assert from 'node:assert/strict';
import { test } from 'vitest';
import { demoDiaryData, sampleEmployers } from '../packages/core/src/demoLedger.ts';
import { buildDraft, draftFacts } from '../packages/core/src/draft.ts';
import { statementHtml } from '../packages/core/src/insights.ts';
import { setupI18n } from '../packages/core/src/i18n.ts';
import { understandAll } from '../packages/core/src/ruleParser.ts';
import { advancePlan, lateDues, lateSummary, lawDueDate, overtimePay, parseUnits, unitWage } from '../packages/core/src/wages.ts';

const work = (id, day, amount = 80000, employerId = 'suresh') =>
  ({ id, employerId, kind: 'work', day, amount, commandId: id, work: { attendance: 'full', rate: amount, overtime: 0 } });
const base = { employerId: 'suresh', kind: 'work', day: '2026-11-26', month: '', attendance: 'full', overtime: '', payment: '',
  entries: [], employers: sampleEmployers, today: '2026-11-26', voice: false, newId: () => 'id-1' };

test('PIECE-01 units in tenths without floating point; pieces must be whole; hours at most 24', () => {
  assert.equal(parseUnits('12', 'piece'), 120);
  assert.equal(parseUnits('7.5', 'hour'), 75);
  assert.equal(parseUnits('१२', 'piece'), 120);
  assert.equal(parseUnits('1.5', 'piece'), null);
  assert.equal(parseUnits('25', 'hour'), null);
  assert.equal(parseUnits('0', 'hour'), null);
  assert.equal(parseUnits('abc', 'hour'), null);
  assert.equal(unitWage(10_008, 75), 75_060);
  assert.equal(unitWage(333, 15), 499);
});

test('PIECE-02 a piece-rate day becomes a full day whose wage is units x rate, shown on the confirm screen', async () => {
  await setupI18n('en');
  const draft = buildDraft({ ...base, basis: 'piece', units: '120', amount: '5' });
  assert.deepEqual(draft.work, { attendance: 'full', rate: 60000, overtime: 0, basis: 'piece', units: 1200, unitRate: 500 });
  assert.equal(draft.amount, 60000);
  assert.deepEqual(draftFacts(draft, 'सुरेश', 'en').find(([label]) => label === 'Paid by'), ['Paid by', '120 pieces × ₹5']);
  assert.equal(buildDraft({ ...base, basis: 'hour', units: '7.5', amount: '100', overtime: '50' }).amount, 80000);
  assert.equal(buildDraft({ ...base, basis: 'piece', units: '', amount: '5' }), 'invalid');
  assert.equal(buildDraft({ ...base, basis: 'hour', units: '2', amount: '100', attendance: 'half' }), 'invalid');
});

test('OT-01 overtime at double rate on an 8-hour day', () => {
  assert.equal(overtimePay(80000, 20), 40000); // 2 hours of a ₹800 day: ₹100/hour x 2 x 2
  assert.equal(overtimePay(70000, 15), 26250);
  assert.equal(overtimePay(33333, 10), 8333);
});

test('ADV-01 advance repayment: days left at the agreed cut, rounded up', () => {
  assert.deepEqual(advancePlan(140000, 20000), { left: 140000, cut: 20000, days: 7 });
  assert.deepEqual(advancePlan(150000, 20000).days, 8);
  assert.equal(advancePlan(0, 20000), null);
  assert.equal(advancePlan(10000, undefined), null);
});

test('LAW-01 legal payment dates: end of shift, last working day of the week, 7th of next month', () => {
  assert.equal(lawDueDate('2026-11-25', 'day'), '2026-11-25');
  assert.equal(lawDueDate('2026-11-25', 'week'), '2026-11-28'); // Wednesday → Saturday
  assert.equal(lawDueDate('2026-11-28', 'week'), '2026-11-28');
  assert.equal(lawDueDate('2026-11-29', 'week'), '2026-12-05'); // a Sunday counts in the next week
  assert.equal(lawDueDate('2026-11-30', 'month'), '2026-12-07');
  assert.equal(lawDueDate('2026-12-15', 'month'), '2027-01-07');
});

test('LAW-02 unpaid days past the legal date, by employer wage period', () => {
  const entries = [work('a', '2026-11-02'), work('b', '2026-11-24'), work('c', '2026-11-26')];
  const daily = demoDiaryData(sampleEmployers, entries);
  assert.deepEqual(lateDues(daily, daily.employers[0], '2026-11-26').map((due) => [due.day, due.late]), [['2026-11-02', 24], ['2026-11-24', 2]]);
  assert.deepEqual(lateSummary(daily, daily.employers[0], '2026-11-26'), { amount: 160000, days: 24, count: 2 });
  const monthly = demoDiaryData([{ ...sampleEmployers[0], period: 'month' }, sampleEmployers[1]], entries);
  assert.deepEqual(lateDues(monthly, monthly.employers[0], '2026-11-26'), []);
});

test('COMPLAINT-01 the complaint pack lists unpaid days with legal due dates and the law', async () => {
  await setupI18n('en');
  const data = demoDiaryData(sampleEmployers, [work('a', '2026-11-02')]);
  const profile = { name: 'Ravi', phone: '', occupation: '', voice: 'female', goal: 0 };
  const html = statementHtml(data, 'suresh', 'en', profile, '2026-11-26', undefined, true);
  assert.match(html, /Unpaid wages record/);
  assert.match(html, /Unpaid work days and legal due dates/);
  assert.match(html, /<td class="n">24<\/td>/);
  assert.match(html, /Code on Wages, 2019/);
  assert.doesNotMatch(statementHtml(data, 'suresh', 'en', profile, '2026-11-26'), /legal due dates/);
});

test('MULTI-01 one sentence about two employers becomes two commands; a date said once applies to both', () => {
  const options = { today: '2026-11-26', employers: sampleEmployers };
  const two = understandAll('कल रमेश के यहाँ काम किया 800 रुपये, सुरेश ने 500 रुपये दिए', options);
  assert.deepEqual(two.map((c) => [c.intent, c.employer_name, c.wage_rupees ?? c.paid_rupees, c.date_ref]),
    [['RECORD_WORK', 'रमेश', 800, '2026-11-25'], ['RECORD_PAYMENT', 'सुरेश', 500, '2026-11-25']]);
  const carried = understandAll('आज रमेश के यहाँ काम किया 800 और सुरेश के यहाँ 600', options);
  assert.deepEqual(carried.map((c) => [c.intent, c.employer_name, c.wage_rupees]), [['RECORD_WORK', 'रमेश', 800], ['RECORD_WORK', 'सुरेश', 600]]);
  const english = understandAll('Ramesh paid me 1,500 and Suresh gave 300', options);
  assert.deepEqual(english.map((c) => [c.intent, c.paid_rupees]), [['RECORD_PAYMENT', 1500], ['RECORD_PAYMENT', 300]]);
});

test('MULTI-02 one employer, or anything unclear, stays a single command', () => {
  const options = { today: '2026-11-26', employers: sampleEmployers };
  assert.equal(understandAll('आज रमेश के यहाँ काम किया, मज़दूरी 800 और 500 मिले', options).length, 1);
  assert.equal(understandAll('रमेश और सुरेश', options).length, 1);
  assert.equal(understandAll('रमेश ने 500 दिए और सुरेश ने शायद 300 दिए', options).length, 1);
});

test('PAYDAY-01 next legal pay day for weekly and monthly employers, with what is unpaid by then', async () => {
  const { upcomingPayDays } = await import('../packages/core/src/wages.ts');
  const { demoDiaryData } = await import('../packages/core/src/demoLedger.ts');
  const employers = [
    { id: 'w', name: 'Weekly', rate: 80000, opening: 0, period: 'week' },
    { id: 'm', name: 'Monthly', rate: 80000, opening: 0, period: 'month' },
    { id: 'd', name: 'Daily', rate: 80000, opening: 0 },
  ];
  const work = (id, employerId, day) => ({ id, employerId, kind: 'work', day, amount: 80000 });
  // Tue 25 Nov 2026 and Wed 26 Nov are due by Sat 28 Nov; November monthly wages by 7 Dec.
  const data = demoDiaryData(employers, [work('1', 'w', '2026-11-24'), work('2', 'w', '2026-11-25'), work('3', 'm', '2026-11-10'),
    work('4', 'd', '2026-11-25'), { id: 'p', employerId: 'w', kind: 'payment', day: '2026-11-25', amount: 40000 }]);
  assert.deepEqual(upcomingPayDays(data, '2026-11-26').map((item) => [item.employer.id, item.dueBy, item.amount, item.days]),
    [['w', '2026-11-28', 120000, 2], ['m', '2026-12-07', 80000, 1]]);
  assert.deepEqual(upcomingPayDays(data, '2026-11-29').map((item) => item.employer.id), ['m']);
});

test('MINWAGE-01 a rate below the worker\'s minimum, or below the national floor wage, is flagged', async () => {
  const { minWageWarning } = await import('../packages/core/src/wages.ts');
  assert.deepEqual(minWageWarning(40000, 45000), { kind: 'below', minimum: 45000 });
  assert.equal(minWageWarning(45000, 45000), null);
  assert.deepEqual(minWageWarning(15000), { kind: 'floor', minimum: 17800 });
  assert.equal(minWageWarning(17800), null);
  assert.equal(minWageWarning(0, 45000), null);
});

test('CHECKIN-01 evening check-in offers the last day with each employer this week, then today\'s drafts like it', async () => {
  const { checkinChoices, checkinDrafts } = await import('../packages/core/src/draft.ts');
  const { sampleEmployers } = await import('../packages/core/src/demoLedger.ts');
  const day = (id, employerId, date, attendance = 'full', rate = 80000) =>
    ({ id, employerId, kind: 'work', day: date, amount: attendance === 'half' ? rate / 2 : rate, work: { attendance, rate, overtime: 0 } });
  const entries = [day('a', 'suresh', '2026-11-20'), day('b', 'suresh', '2026-11-24', 'half', 90000), day('c', 'ramesh', '2026-11-10'),
    day('d', 'ramesh', '2026-11-25', 'absent')];
  const choices = checkinChoices(entries, sampleEmployers, '2026-11-26');
  assert.deepEqual(choices.map((entry) => entry.id), ['b']);
  let next = 0;
  const drafts = checkinDrafts(choices, entries, sampleEmployers, '2026-11-26', () => 'id' + next++);
  assert.deepEqual(drafts.map((draft) => [draft.employerId, draft.day, draft.work.attendance, draft.amount]), [['suresh', '2026-11-26', 'half', 45000]]);
  // Once today is recorded for that employer, there is nothing to offer.
  assert.equal(checkinChoices([...entries, day('e', 'suresh', '2026-11-26')], sampleEmployers, '2026-11-26').length, 0);
});

test('USUAL-01 the entry form starts with the employer used most this month and the usual attendance', async () => {
  const { usualChoices } = await import('../packages/core/src/draft.ts');
  const { sampleEmployers } = await import('../packages/core/src/demoLedger.ts');
  const work = (id, employerId, day, attendance = 'full') => ({ id, employerId, kind: 'work', day, amount: 1, work: { attendance, rate: 1, overtime: 0 } });
  const entries = [work('1', 'suresh', '2026-11-20', 'half'), work('2', 'ramesh', '2026-11-21', 'half'), work('3', 'ramesh', '2026-11-22', 'half'),
    work('4', 'suresh', '2026-09-01'), work('5', 'suresh', '2026-09-02')];
  assert.deepEqual(usualChoices(entries, sampleEmployers, '2026-11-26'), { employerId: 'ramesh', attendance: 'half' });
  assert.deepEqual(usualChoices([], sampleEmployers, '2026-11-26'), { employerId: undefined, attendance: 'full' });
});
