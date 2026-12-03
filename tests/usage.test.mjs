import assert from 'node:assert/strict';
import { test } from 'vitest';
import { addCount, configureUsage, countUsage, dueDays, sendUsage, setUsageEnabled } from '../packages/core/src/usage.ts';

const memory = () => {
  const map = new Map();
  return { map, get: async (key) => map.get(key) ?? null, set: async (key, value) => { map.set(key, value); }, remove: async (key) => { map.delete(key); } };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test('USAGE-02 counts only when switched on; sends finished days once with a monthly code; off deletes everything', async () => {
  const store = memory();
  await configureUsage(store, (size) => new Uint8Array(size).fill(171));
  countUsage('saved', '2026-12-01');
  await settle();
  assert.equal(store.map.size, 0);

  await setUsageEnabled(true);
  countUsage('saved', '2026-12-01');
  countUsage('saved', '2026-12-01');
  countUsage('voice_unclear', '2026-12-02');
  await settle();
  const sent = [];
  assert.equal(await sendUsage(async (code, day, counts) => { sent.push([code, day, counts]); }, '2026-12-02'), 1);
  assert.deepEqual(sent, [['abababababababab', '2026-12-01', { saved: 2 }]]);
  assert.deepEqual(JSON.parse(store.map.get('usage-counts')), { '2026-12-02': { voice_unclear: 1 } });

  await setUsageEnabled(false);
  assert.equal(store.map.has('usage-counts'), false);
  assert.equal(store.map.has('usage-on'), false);
});

test('USAGE-03 counts stop at 9999; only days before today and within 14 days are due', () => {
  let all = {};
  for (let i = 0; i < 3; i++) all = addCount(all, '2026-12-01', 'saved');
  assert.deepEqual(all, { '2026-12-01': { saved: 3 } });
  assert.equal(addCount({ d: { saved: 9999 } }, 'd', 'saved').d.saved, 9999);
  assert.deepEqual(dueDays({ '2026-11-01': {}, '2026-11-25': {}, '2026-12-03': {} }, '2026-12-03'), ['2026-11-25']);
});
