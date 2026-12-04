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
    '*Mohan*: 1 days, earned ₹500, paid ₹0, still to pay *₹500*. From Ravi’s MehnatMoney diary.');
});

test('TEAM-06 attendance by voice: names in any script, half and not-came words, and "everyone came"', async () => {
  const { crewMarksFromSpeech } = await import('../packages/core/src/crew.ts');
  const team = [{ id: 'r', name: 'Raju', rate: 60000 }, { id: 'm', name: 'Mohan', rate: 50000 }, { id: 's', name: 'Sohan Kumar', rate: 50000 }];
  assert.deepEqual(crewMarksFromSpeech('राजू और मोहन आए, सोहन आधा दिन', team), { r: 'full', m: 'full', s: 'half' });
  assert.deepEqual(crewMarksFromSpeech('Raju came, Mohan did not come', team), { r: 'full', m: 'absent' });
  assert.deepEqual(crewMarksFromSpeech('सब आए', team), { r: 'full', m: 'full', s: 'full' });
  assert.deepEqual(crewMarksFromSpeech('आज बारिश थी', team), {});
});

test('TEAM-07 each name takes what is said after it; "everyone except" marks the rest', async () => {
  const { crewMarksFromSpeech } = await import('../packages/core/src/crew.ts');
  const team = [{ id: 'r', name: 'राजू', rate: 60000 }, { id: 'm', name: 'मोहन', rate: 50000 }, { id: 's', name: 'सोहन', rate: 50000 }];
  // Without commas: one name's "not came" must not spill onto the others.
  assert.deepEqual(crewMarksFromSpeech('raju aaya mohan nahi aaya', team), { r: 'full', m: 'absent' });
  assert.deepEqual(crewMarksFromSpeech('राजू मोहन आए सोहन छुट्टी पर', team), { r: 'full', m: 'full', s: 'absent' });
  assert.deepEqual(crewMarksFromSpeech('राजू आधा दिन मोहन पूरा दिन', team), { r: 'half', m: 'full' });
  // Everyone, then the one who was different.
  assert.deepEqual(crewMarksFromSpeech('सब आए सिर्फ़ सोहन नहीं आया', team), { r: 'full', m: 'full', s: 'absent' });
  assert.deepEqual(crewMarksFromSpeech('सोहन को छोड़कर सब आए', team), { r: 'full', m: 'full', s: 'absent' });
});
