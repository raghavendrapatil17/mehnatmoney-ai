import assert from 'node:assert/strict';
import { test } from 'vitest';
import { configureDiaryApi, loadDiary } from '../packages/core/src/diaryApi.ts';
import { recentFrom } from '../packages/core/src/demoLedger.ts';

// A stand-in Supabase client that records which tables were filtered by date.
function fakeClient(calls) {
  const builder = (table) => {
    const query = {
      select: () => query,
      gte: (column, day) => { calls.push([table, column, day]); return query; },
      order: () => query,
      range: async () => ({ data: [], error: null }),
      maybeSingle: async () => ({ data: null, error: null }),
    };
    return query;
  };
  return { from: builder };
}

test('RECENT-01 a recent load filters entries by date but never balances, unpaid days or employers', async () => {
  const calls = [];
  configureDiaryApi(fakeClient(calls), () => 'id');
  const day = recentFrom('2026-12-03');
  assert.equal(day, '2026-08-05');
  const recent = await loadDiary({ since: day });
  assert.equal(recent.partial, true);
  assert.deepEqual(calls.map(([table]) => table).sort(), ['deductions', 'employer_statements', 'expenses', 'payments', 'work_logs']);
  assert.ok(calls.every(([, , value]) => value === day));
  calls.length = 0;
  const full = await loadDiary();
  assert.equal(full.partial, undefined);
  assert.equal(calls.length, 0);
});
