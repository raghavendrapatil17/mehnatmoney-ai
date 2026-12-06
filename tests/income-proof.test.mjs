import assert from 'node:assert/strict';
import { test } from 'vitest';
import { daysText, financialYear, yearIncome, yearIncomeHtml } from '../packages/core/src/insights.ts';
import { setupI18n } from '../packages/core/src/i18n.ts';

const employers = [{ id: 's', name: 'Suresh', rate: 80000, opening: 0 }, { id: 'r', name: 'Ramesh <b>', rate: 60000, opening: 0 }];
let n = 0;
const e = (employerId, kind, day, amount, extra = {}) => ({ id: String(++n), employerId, kind, day, amount, ...extra });
const full = { attendance: 'full', rate: 80000, overtime: 0 };
const half = { attendance: 'half', rate: 60000, overtime: 0 };

test('INCOME-01 the financial year runs April to March', () => {
  assert.equal(financialYear('2026-12-06'), 2026);
  assert.equal(financialYear('2027-03-31'), 2026);
  assert.equal(financialYear('2026-04-01'), 2026);
  assert.equal(financialYear('2026-03-31'), 2025);
  assert.equal(daysText(9), '4½');
  assert.equal(daysText(10), '5');
});

test('INCOME-02 a year adds up wages per employer; half days are exact; other money is not wages', () => {
  const entries = [
    e('s', 'work', '2026-04-01', 80000, { work: full }), e('s', 'work', '2026-12-05', 80000, { work: full }),
    e('r', 'work', '2027-03-31', 30000, { work: half }), e('s', 'payment', '2026-12-06', 120000), e('s', 'advance', '2026-05-01', 10000),
    e('s', 'deduction', '2026-12-06', 5000), e('r', 'payment', '2027-03-31', 30000),
    // Not counted: outside the year, cancelled, sample, an absent day, spending, money added and the employer's own claim.
    e('s', 'work', '2026-03-31', 80000, { work: full }), e('s', 'work', '2027-04-01', 80000, { work: full }),
    e('s', 'work', '2026-06-01', 80000, { work: full, voided: true }), e('s', 'payment', '2026-06-01', 99900, { sample: true }),
    e('s', 'work', '2026-06-02', 0, { work: { attendance: 'absent', rate: 80000, overtime: 0 } }),
    e('', 'expense', '2026-06-03', 5000, { category: 'food' }), e('', 'income', '2026-06-03', 50000, { category: 'family' }),
    e('s', 'statement', '2026-06-01', 999900),
  ];
  const year = yearIncome({ employers, entries, balances: {}, dues: [], profile: {} }, 2026);
  assert.equal(year.from, '2026-04-01');
  assert.equal(year.to, '2027-03-31');
  assert.deepEqual(year.employers, [
    { name: 'Suresh', halfDays: 4, earned: 160000, received: 130000, deducted: 5000 },
    { name: 'Ramesh <b>', halfDays: 1, earned: 30000, received: 30000, deducted: 0 },
  ]);
  assert.equal(year.halfDays, 5);
  assert.equal(year.earned, 190000);
  assert.equal(year.received, 160000);
  assert.equal(year.deducted, 5000);
  assert.equal(year.months, 3); // April, December, March
});

test('INCOME-03 the printed page escapes names and says it is the worker’s own record', async () => {
  await setupI18n('en');
  const entries = [e('r', 'work', '2026-05-01', 60000, { work: full }), e('r', 'payment', '2026-05-02', 60000)];
  const html = yearIncomeHtml({ employers, entries, balances: {}, dues: [], profile: {} }, 2026, 'en',
    { name: 'Raju', phone: '9876543210', occupation: 'painter', voice: 'female', goal: 0 }, '2026-12-06');
  assert.ok(html.includes('Ramesh &lt;b&gt;'));
  assert.ok(!html.includes('Ramesh <b>'));
  assert.ok(html.includes('₹600'));
  assert.ok(html.includes('Raju'));
  assert.ok(/own diary/i.test(html));
});
