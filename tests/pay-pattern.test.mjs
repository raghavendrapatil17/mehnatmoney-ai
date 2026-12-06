import assert from 'node:assert/strict';
import { test } from 'vitest';
import { payPattern } from '../packages/core/src/wages.ts';

const employer = { id: 'e', name: 'Suresh', rate: 80000, opening: 0 };
let n = 0;
const entry = (kind, day, amount, extra = {}) => ({ id: String(++n), employerId: 'e', kind, day, amount, ...extra });
const diary = (entries, who = employer) => ({ employers: [who], entries, balances: {}, dues: [], profile: {} });

test('PAY-01 each payment settles the oldest unpaid day; delay is weighted by money', () => {
  // Paid the same day for 1 Nov; 2 and 3 Nov paid on 5 Nov (3 and 2 days late); 4 Nov still unpaid.
  const entries = [entry('work', '2026-11-01', 80000), entry('work', '2026-11-02', 80000), entry('work', '2026-11-03', 80000),
    entry('work', '2026-11-04', 80000), entry('payment', '2026-11-01', 80000), entry('payment', '2026-11-05', 160000)];
  // (0 + 3 + 2) × ₹800 / ₹2,400 = 1.67 → about 2 days; only 1 Nov was by the same-day legal deadline: 33%; 75% paid.
  assert.deepEqual(payPattern(diary(entries), employer), { paidDays: 3, usualDelay: 2, onTimePercent: 33, paidPercent: 75 });
});

test('PAY-02 nothing is said until three work days are fully paid; cancelled and sample entries do not count', () => {
  const entries = [entry('work', '2026-11-01', 80000), entry('work', '2026-11-02', 80000), entry('work', '2026-11-03', 80000),
    entry('payment', '2026-11-04', 160000), entry('payment', '2026-11-04', 80000, { voided: true }),
    entry('payment', '2026-11-04', 80000, { sample: true })];
  assert.equal(payPattern(diary(entries), employer), null);
});

test('PAY-03 an advance paid before the work counts as paid on time, with no delay', () => {
  const weekly = { ...employer, period: 'week' };
  const entries = [entry('advance', '2026-11-01', 160000), entry('work', '2026-11-02', 80000), entry('work', '2026-11-03', 80000),
    entry('work', '2026-11-04', 80000), entry('payment', '2026-11-04', 80000)];
  assert.deepEqual(payPattern(diary(entries, weekly), weekly), { paidDays: 3, usualDelay: 0, onTimePercent: 100, paidPercent: 100 });
});

test('PAY-04 money owed from before the diary is paid first and never timed; a weekly employer is on time until Saturday', () => {
  const weekly = { ...employer, opening: 50000, period: 'week' };
  // Mon 2 Nov to Wed 4 Nov; the week's deadline is Saturday 7 Nov. ₹500 old debt + ₹2,400 paid on Sat 7 Nov.
  const entries = [entry('work', '2026-11-02', 80000), entry('work', '2026-11-03', 80000), entry('work', '2026-11-04', 80000),
    entry('payment', '2026-11-07', 290000)];
  // Delays 5, 4 and 3 days → 4 on average; all by Saturday.
  assert.deepEqual(payPattern(diary(entries, weekly), weekly), { paidDays: 3, usualDelay: 4, onTimePercent: 100, paidPercent: 100 });
});

test('PAY-05 a cut from wages settles the day like a payment; other employers are ignored', () => {
  const entries = [entry('work', '2026-11-01', 80000), entry('work', '2026-11-02', 80000), entry('work', '2026-11-03', 80000),
    entry('deduction', '2026-11-03', 20000), entry('payment', '2026-11-03', 220000),
    { ...entry('payment', '2026-11-01', 999900), employerId: 'other' }];
  const pattern = payPattern(diary(entries), employer);
  assert.equal(pattern.paidDays, 3);
  assert.equal(pattern.paidPercent, 100);
  // ₹800 × 2 + ₹800 × 1 + 0 = ₹2,400·days over ₹2,400 → 1 day.
  assert.equal(pattern.usualDelay, 1);
});
