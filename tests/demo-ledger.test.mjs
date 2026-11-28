import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  employerBalance, parsePaise, periodSummary, sampleEmployers, sampleEntries, sampleMonth,
  todayInKolkata, workAmount,
} from '../packages/core/src/demoLedger.ts';

test('October demo keeps pending and discrepancy separate', () => {
  const employer = sampleEmployers[0];
  const report = periodSummary(sampleEntries, sampleMonth, employer.id);
  assert.deepEqual(report, { days: 25, earned: 2_000_000, expected: 2_000_000, stated: 1_800_000 });
  assert.equal(report.expected - report.stated, 200_000);
  assert.deepEqual(employerBalance(employer, sampleEntries), { pending: 400_000, advance: 0 });
});

test('money stays in paise and half days round down as in the database', () => {
  assert.equal(parsePaise('८००.०१'), 80_001);
  assert.equal(parsePaise('0.5'), 50);
  assert.equal(parsePaise('1.001'), null);
  assert.equal(workAmount(80_001, 'half', 250), 40_250);
  assert.equal(workAmount(80_001, 'absent', 250), 0);
});

test('voided payments restore pending and other employers do not offset it', () => {
  const employer = { id: 'a', name: 'A', rate: 80_000, opening: 30_000 };
  const entries = [
    { id: '1', employerId: 'a', kind: 'payment', day: '2026-10-04', amount: 50_000 },
    { id: '2', employerId: 'b', kind: 'payment', day: '2026-10-04', amount: 30_000 },
  ];
  assert.deepEqual(employerBalance(employer, entries), { pending: 0, advance: 20_000 });
  assert.deepEqual(employerBalance(employer, [{ ...entries[0], voided: true }, entries[1]]),
    { pending: 30_000, advance: 0 });
});

test('entry date follows the Kolkata day boundary', () => {
  assert.equal(todayInKolkata(new Date('2026-10-31T19:00:00Z')), '2026-11-01');
});
