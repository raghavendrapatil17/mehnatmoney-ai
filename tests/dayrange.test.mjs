import assert from 'node:assert/strict';
import { test } from 'vitest';
import { sampleEmployers } from '../packages/core/src/demoLedger.ts';
import { understandAll, workDayRange } from '../packages/core/src/ruleParser.ts';

// Thursday 26 November 2026.
const today = '2026-11-26';
const options = { today, employers: sampleEmployers };
const days = (text) => understandAll(text, options).map((command) => [command.intent, command.date_ref, command.wage_rupees]);

test('RANGE-01 weekday to weekday in the latest such week', () => {
  assert.deepEqual(days('सुरेश के यहाँ सोमवार से बुधवार काम किया 800'),
    [['RECORD_WORK', '2026-11-23', 800], ['RECORD_WORK', '2026-11-24', 800], ['RECORD_WORK', '2026-11-25', 800]]);
  // Friday to Saturday is last week's, since this week's has not happened yet.
  assert.deepEqual(understandAll('worked for Suresh friday to saturday', options).map((c) => c.date_ref),
    ['2026-11-20', '2026-11-21']);
  assert.equal(understandAll('somvar se shanivar ramesh ke yahan kaam kiya', options).length, 6);
});

test('RANGE-02 date to date, and a number of days ending today', () => {
  assert.deepEqual(understandAll('रमेश के यहाँ 1 से 3 तारीख तक काम किया', options).map((c) => c.date_ref),
    ['2026-11-01', '2026-11-02', '2026-11-03']);
  assert.deepEqual(understandAll('सुरेश के यहाँ 3 दिन काम किया', options).map((c) => c.date_ref),
    ['2026-11-24', '2026-11-25', '2026-11-26']);
  // 20 to 28 includes days still ahead this month, so it is last month's.
  assert.equal(workDayRange('20 से 28 तारीख काम', today).days[0], '2026-10-20');
});

test('RANGE-03 one day, payments and money amounts are not mistaken for ranges', () => {
  assert.equal(understandAll('सुरेश के यहाँ आज काम किया 800', options).length, 1);
  assert.equal(understandAll('सुरेश ने 500 रुपये दिए', options)[0].intent, 'RECORD_PAYMENT');
  assert.equal(workDayRange('सुरेश ने 1 से 3 हज़ार दिए', today), null);
  assert.equal(workDayRange('2 दिन पहले काम किया', today), null);
});
