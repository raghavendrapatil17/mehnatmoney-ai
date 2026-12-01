import assert from 'node:assert/strict';
import { test } from 'vitest';
import { crewBalances, crewDayItems, crewDayPay, crewMarks, crewShareText } from '../packages/core/src/crew.ts';
import { setupI18n } from '../packages/core/src/i18n.ts';

const members = [{ id: 'raju', name: 'Raju', rate: 60001 }, { id: 'mohan', name: 'Mohan', rate: 50000 }, { id: 'old', name: 'Old', rate: 1, archived: true }];

test('TEAM-03 a day is the full rate, half rounded down to the paisa, or nothing', () => {
  assert.equal(crewDayPay(60001, 'full'), 60001);
  assert.equal(crewDayPay(60001, 'half'), 30000);
  assert.equal(crewDayPay(60001, 'absent'), 0);
  assert.throws(() => crewDayPay(100.5, 'full'));
});

test('TEAM-04 balances leave out cancelled entries; a day already saved is not saved again', () => {
  const entries = [
    { id: '1', memberId: 'raju', kind: 'work', day: '2026-11-01', attendance: 'full', amount: 60001 },
    { id: '2', memberId: 'raju', kind: 'work', day: '2026-11-02', attendance: 'half', amount: 30000 },
    { id: '3', memberId: 'raju', kind: 'payment', day: '2026-11-02', amount: 50000 },
    { id: '4', memberId: 'mohan', kind: 'work', day: '2026-11-01', attendance: 'full', amount: 50000, voided: true },
  ];
  const data = { members, entries };
  assert.deepEqual(crewBalances(data).raju, { days: 1.5, earned: 90001, paid: 50000, pending: 40001 });
  assert.deepEqual(crewBalances(data).mohan, { days: 0, earned: 0, paid: 0, pending: 0 });
  assert.deepEqual(crewMarks(data, '2026-11-01'), { raju: 'full' });
  assert.deepEqual(crewDayItems(data, '2026-11-01', { raju: 'half', mohan: 'half', old: 'full' }),
    [{ memberId: 'mohan', kind: 'work', day: '2026-11-01', attendance: 'half', amount: 25000 }]);
});

test('TEAM-05 a worker’s record reads as a fixed sentence', async () => {
  await setupI18n('en');
  const data = { members, entries: [{ id: '1', memberId: 'mohan', kind: 'work', day: '2026-11-01', attendance: 'full', amount: 50000 }] };
  assert.equal(crewShareText(data, members[1], 'Ravi', 'en'),
    'Mohan: 1 days, earned ₹500, paid ₹0, still to pay ₹500. From Ravi’s MehnatMoney diary.');
});
