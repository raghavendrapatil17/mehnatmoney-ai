import assert from 'node:assert/strict';
import { test } from 'vitest';
import { demoDiaryData, sampleEmployers } from '../packages/core/src/demoLedger.ts';
import {
  applyOutbox, draftEntries, overdueEmployers, reminderMessage, statementData, statementHtml, weekReply, weekSummary,
} from '../packages/core/src/insights.ts';
import { setupI18n } from '../packages/core/src/i18n.ts';

const work = (id, day, amount = 80000) =>
  ({ id, employerId: 'suresh', kind: 'work', day, amount, commandId: id, work: { attendance: 'full', rate: amount, overtime: 0 } });
const pay = (id, day, amount, kind = 'payment') => ({ id, employerId: 'suresh', kind, day, amount, commandId: id });
const spend = (id, day, amount) => ({ id, employerId: '', kind: 'expense', day, amount, category: 'food', commandId: id });
const profile = { name: 'Ravi <b>', phone: '9876543210', occupation: '', voice: 'female', goal: 0 };

test('WEEK-01 the last 7 days, today included: days, earned, received and spent', async () => {
  await setupI18n('en');
  const entries = [work('a', '2026-11-20'), work('b', '2026-11-24'), work('c', '2026-11-26'), pay('p', '2026-11-25', 50000),
    spend('s', '2026-11-26', 12000), { ...work('v', '2026-11-25'), voided: true }, work('old', '2026-11-19')];
  const week = weekSummary(entries, '2026-11-26');
  assert.deepEqual(week, { start: '2026-11-20', end: '2026-11-26', days: 3, earned: 240000, received: 50000, spent: 12000 });
  assert.equal(weekReply('en', week),
    'In the last 7 days you worked 3 days and earned ₹2,400. You received ₹500 and spent ₹120.');
});

test('UNPAID-01 an employer unpaid for 7 days or more is listed, longest wait first', async () => {
  await setupI18n('en');
  const entries = [work('a', '2026-11-01'), work('b', '2026-11-02'), pay('p', '2026-11-03', 80000)];
  const data = demoDiaryData(sampleEmployers, entries);
  const late = overdueEmployers(data, '2026-11-10');
  assert.equal(late.length, 1);
  assert.deepEqual([late[0].employer.id, late[0].days, late[0].due, late[0].from], ['suresh', 8, 80000, '2026-11-02']);
  assert.deepEqual(overdueEmployers(data, '2026-11-08'), []);
  assert.equal(reminderMessage('en', late[0], 'Ravi', '2026-11-10'),
    'Namaste सुरेश ji. My wages of *₹800* for work from *2 November* to *2 November* are still pending. Please pay when you can. Thank you. — Ravi');
});

test('STATEMENT-01 one employer: rows, totals and what is owed; names are escaped in the PDF page', async () => {
  await setupI18n('en');
  const entries = [work('a', '2026-10-01'), work('b', '2026-10-02'), pay('p', '2026-10-03', 50000),
    pay('adv', '2026-11-01', 10000, 'advance'), { ...work('x', '2026-10-04'), employerId: 'ramesh' }];
  const data = demoDiaryData(sampleEmployers, entries);
  const october = statementData(data, 'suresh', '2026-10');
  assert.deepEqual([october.rows.length, october.days, october.earned, october.received, october.advances],
    [3, 2, 160000, 50000, 0]);
  assert.equal(october.balance.pending, 100000);
  const html = statementHtml(data, 'suresh', 'en', profile, '2026-11-26', '2026-10');
  assert.match(html, /Wage statement/);
  assert.match(html, /Ravi &lt;b&gt;/);
  assert.doesNotMatch(html, /Ravi <b>/);
  assert.match(html, /Pending now: ₹1,000/);
  assert.match(html, /Not legal proof/);
});

test('OFFLINE-01 queued entries show at once, marked pending, with balances by the database rules', () => {
  const saved = demoDiaryData(sampleEmployers, [work('a', '2026-11-01')]);
  const draft = { id: 'd1', employerId: 'suresh', kind: 'work', day: '2026-11-02', amount: 80000, source: 'tap',
    work: { attendance: 'full', rate: 80000, overtime: 0 }, paymentAmount: 50000 };
  const newEmployer = { id: 'mahesh', name: 'Mahesh', rate: 70000, opening: 0 };
  const view = applyOutbox(saved, [{ type: 'employer', employer: newEmployer }, { type: 'entry', draft }, { type: 'void', commandId: 'a' }]);
  assert.equal(view.employers.some((employer) => employer.id === 'mahesh'), true);
  assert.deepEqual(view.entries.filter((entry) => entry.pending).map((entry) => [entry.kind, entry.amount]), [['work', 80000], ['payment', 50000]]);
  assert.equal(view.entries.find((entry) => entry.id === 'a').voided, true);
  assert.equal(view.balances.suresh.pending, 30000);
  assert.equal(applyOutbox(saved, []), saved);
  // A retried draft keeps its UUID and is never added twice.
  assert.equal(applyOutbox(applyOutbox(saved, [{ type: 'entry', draft }]), [{ type: 'entry', draft }]).entries.length, 3);
  assert.deepEqual(draftEntries(draft).map((entry) => entry.commandId), ['d1', 'd1']);
});

test('REPORT-01 the monthly report adds up wages, payments, cuts, spending and savings for the month only', async () => {
  const { monthlyReport, monthlyReportHtml } = await import('../packages/core/src/insights.ts');
  const { demoDiaryData, sampleEmployers } = await import('../packages/core/src/demoLedger.ts');
  const { setupI18n } = await import('../packages/core/src/i18n.ts');
  await setupI18n('en');
  const entries = [
    { id: '1', employerId: 'suresh', kind: 'work', day: '2026-11-03', amount: 80000 },
    { id: '2', employerId: 'suresh', kind: 'work', day: '2026-11-04', amount: 40000 },
    { id: '3', employerId: 'suresh', kind: 'payment', day: '2026-11-05', amount: 100000 },
    { id: '4', employerId: 'ramesh', kind: 'advance', day: '2026-11-06', amount: 20000 },
    { id: '5', employerId: 'suresh', kind: 'deduction', day: '2026-11-07', amount: 5000 },
    { id: '6', employerId: '', kind: 'expense', day: '2026-11-08', amount: 30000, category: 'food' },
    { id: '7', employerId: 'suresh', kind: 'work', day: '2026-10-30', amount: 80000 },
    { id: '8', employerId: 'suresh', kind: 'payment', day: '2026-11-09', amount: 999, voided: true },
  ];
  const r = monthlyReport(demoDiaryData(sampleEmployers, entries), '2026-11');
  assert.deepEqual(r.employers.map((row) => [row.employer.id, row.days, row.earned, row.received, row.deducted]),
    [['suresh', 2, 120000, 100000, 5000], ['ramesh', 0, 0, 20000, 0]]);
  assert.deepEqual([r.earned, r.received, r.spent, r.saved], [120000, 120000, 30000, 90000]);
  const html = monthlyReportHtml(demoDiaryData(sampleEmployers, entries), '2026-11', 'en', { name: 'Ravi', phone: '', occupation: '', voice: 'female', goal: 0 }, '2026-11-26');
  assert.match(html, /Monthly report · November 2026/);
  assert.match(html, /Saved \(received − spent\): ₹900/);
});

test('SHARE-01 the share picture shows the month, earned, received, pending, tiles and one row per employer', async () => {
  const { shareCard } = await import('../packages/core/src/insights.ts');
  const { demoDiaryData, sampleEmployers } = await import('../packages/core/src/demoLedger.ts');
  const { setupI18n } = await import('../packages/core/src/i18n.ts');
  await setupI18n('en');
  const entries = [
    { id: '1', employerId: 'suresh', kind: 'work', day: '2026-11-03', amount: 80000 },
    { id: '2', employerId: 'suresh', kind: 'payment', day: '2026-11-04', amount: 50000 },
    { id: '3', employerId: 'ramesh', kind: 'work', day: '2026-11-05', amount: 60000 },
  ];
  const card = shareCard(demoDiaryData(sampleEmployers, entries), '2026-11', 'en', '2026-11-26');
  assert.equal(card.month, 'November 2026');
  assert.equal(card.amount, '₹1,400');
  assert.equal(card.received, '₹500 Received');
  assert.equal(card.pending, '₹900 pending');
  assert.equal(card.progress, 36);
  assert.deepEqual(card.rows.map((row) => row.pending), ['₹300 pending', '₹600 pending']);
  assert.match(card.footer, /26 November 2026$/);
});
