import assert from 'node:assert/strict';
import { test } from 'vitest';
import i18next from 'i18next';
import { setupI18n } from '../packages/core/src/i18n.ts';
import {
  daysBetween, demoDiaryData, monthSummary, oldestUnpaid, repeatableYesterday, sampleEmployers, sampleEntriesFor,
} from '../packages/core/src/demoLedger.ts';
import { formatDay, waitingFor } from '../packages/core/src/dates.ts';
import { readAnswer } from '../packages/core/src/yesNo.ts';
import { summaryText, whatsappLink } from '../packages/core/src/share.ts';

await setupI18n('en');
const today = '2026-11-27';

test('SUM-01 PRD sample month: 25 days, ₹20,000 earned, ₹16,000 received, paise exact', () => {
  const entries = [
    ...sampleEntriesFor('2026-10', 'suresh'),
    { id: 'd', employerId: 'suresh', kind: 'deduction', day: '2026-10-27', amount: 5_050 },
    { id: 'a', employerId: 'ramesh', kind: 'advance', day: '2026-10-02', amount: 100_000 },
    { id: 'v', employerId: 'ramesh', kind: 'payment', day: '2026-10-03', amount: 999, voided: true },
    { id: 'n', employerId: 'ramesh', kind: 'payment', day: '2026-11-01', amount: 7 },
  ];
  const { rows, total } = monthSummary(entries, sampleEmployers, '2026-10');
  const suresh = rows.find((row) => row.employerId === 'suresh');
  assert.deepEqual(suresh, { employerId: 'suresh', days: 25, earned: 2_000_000, received: 1_600_000, advances: 0,
    deducted: 5_050, expected: 1_994_950 });
  assert.equal(rows.find((row) => row.employerId === 'ramesh').advances, 100_000);
  assert.equal(total.earned, 2_000_000);
  assert.equal(total.received, 1_600_000);
  assert.equal(total.advances, 100_000);
  assert.deepEqual(monthSummary(entries, sampleEmployers, '2026-09').rows, []);
});

test('OVERDUE-01 oldest unpaid day and how long it has waited', () => {
  const data = demoDiaryData(sampleEmployers, sampleEntriesFor('2026-10', 'suresh'));
  // ₹16,000 paid clears the first 20 of 25 days; day 21 is the oldest still unpaid.
  assert.equal(oldestUnpaid(data.dues, 'suresh').day, '2026-10-21');
  assert.equal(oldestUnpaid(data.dues, 'ramesh'), undefined);
  assert.equal(daysBetween('2026-10-21', today), 37);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(waitingFor('2026-10-21', today), '37 days ago');
  assert.equal(waitingFor('2026-11-26', today), 'Yesterday');
});

test('DATE-01 friendly dates: today, yesterday, day and month, year only when different', async () => {
  assert.equal(formatDay(today, 'en', today), 'Today');
  assert.equal(formatDay('2026-11-26', 'en', today), 'Yesterday');
  assert.equal(formatDay('2026-11-05', 'en', today), '5 November');
  assert.equal(formatDay('2025-11-05', 'en', today), '5 November 2025');
  await i18next.changeLanguage('hi');
  try {
    assert.equal(formatDay(today, 'hi', today), 'आज');
    assert.equal(formatDay('2026-11-26', 'hi', today), 'कल');
    assert.match(formatDay('2026-11-05', 'hi', today), /नवंबर/);
  } finally {
    await i18next.changeLanguage('en');
  }
});

test('REPEAT-01 same as yesterday offers only yesterday’s work not yet recorded today', () => {
  const work = { attendance: 'half', rate: 80_000, overtime: 0 };
  const entries = [
    { id: '1', employerId: 'a', kind: 'work', day: '2026-11-26', amount: 40_000, work },
    { id: '2', employerId: 'b', kind: 'work', day: '2026-11-26', amount: 40_000, work },
    { id: '3', employerId: 'b', kind: 'work', day: today, amount: 40_000, work },
    { id: '4', employerId: 'c', kind: 'work', day: '2026-11-26', amount: 40_000, work, voided: true },
    { id: '5', employerId: 'd', kind: 'payment', day: '2026-11-26', amount: 100 },
  ];
  assert.deepEqual(repeatableYesterday(entries, today, '2026-11-26').map((entry) => entry.id), ['1']);
});

test('VOICE-YES spoken answers on the confirmation screen', () => {
  for (const text of ['हाँ', 'हां जी', 'haan', 'Haan ji', 'yes', 'ठीक है', 'सही है']) assert.equal(readAnswer(text), 'yes', text);
  for (const text of ['नहीं', 'nahin', 'no', 'mat karo', 'रद्द करो']) assert.equal(readAnswer(text), 'no', text);
  for (const text of ['बदलो', 'badlo', 'ठीक करो', 'edit']) assert.equal(readAnswer(text), 'edit', text);
  // Mixed or unrelated speech never counts as yes.
  for (const text of ['haan nahin', 'हाँ नहीं', 'रमेश', '', 'पाँच सौ']) assert.equal(readAnswer(text), null, text);
});

test('SHARE-01 WhatsApp text uses stored amounts and says it is self-recorded', () => {
  const entries = sampleEntriesFor('2026-10', 'suresh');
  const data = demoDiaryData(sampleEmployers, entries);
  const text = summaryText('en', '2026-10', monthSummary(entries, sampleEmployers, '2026-10'), data.employers, data.balances);
  // Formatted for WhatsApp: bold title, names and amounts owed; one block per employer; italic note.
  assert.equal(text, [
    '*📒 MehnatMoney – October 2026*',
    '',
    '• *सुरेश*: 25 days, earned ₹20,000, received ₹16,000.',
    '   Pending *₹4,000*.',
    '━━━━━━━━━━',
    '*Total earned ₹20,000. Total pending ₹4,000.*',
    '',
    '_From my own diary (MehnatMoney). Self-recorded, not legal proof._',
  ].join('\n'));
  assert.equal(whatsappLink('a b&c'), 'https://wa.me/?text=a%20b%26c');
});

test('SHARE-02 the work-day check message bolds the employer and dates, never the link', async () => {
  const { checkShareMessage } = await import('../packages/core/src/share.ts');
  const text = checkShareMessage('en', 'Suresh', '2026-11-02', '2026-11-08', 'https://example.test/confirm/abc', '2026-11-10');
  assert.match(text, /\*Suresh\*/);
  assert.match(text, /\*2 November\*/);
  assert.match(text, /https:\/\/example\.test\/confirm\/abc/);
  assert.doesNotMatch(text, /\*https/);
});

test('FORMAT-01 rates go back into inputs exactly; months shift across years', async () => {
  const { paiseToInput, shiftMonth } = await import('../packages/core/src/format.ts');
  const { parsePaise } = await import('../packages/core/src/demoLedger.ts');
  for (const paise of [80_000, 80_001, 80_050, 5, 0, 99_999_999]) assert.equal(parsePaise(paiseToInput(paise)), paise);
  assert.equal(paiseToInput(80_005), '800.05');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
});

test('DRAFT-01 balance after a draft: work and payment, payment into advance, statement unchanged', async () => {
  const { balanceAfter } = await import('../packages/core/src/draft.ts');
  const zero = { pending: 0, advance: 0 };
  const draft = (extra) => ({ id: 'x', employerId: 'a', day: '2026-11-27', ...extra });
  assert.deepEqual(balanceAfter(zero, draft({ kind: 'work', amount: 80_000, paymentAmount: 50_000 })), { pending: 30_000, advance: 0 });
  assert.deepEqual(balanceAfter({ pending: 10_000, advance: 0 }, draft({ kind: 'payment', amount: 30_000 })), { pending: 0, advance: 20_000 });
  assert.deepEqual(balanceAfter({ pending: 0, advance: 20_000 }, draft({ kind: 'work', amount: 80_000 })), { pending: 60_000, advance: 0 });
  assert.deepEqual(balanceAfter({ pending: 5, advance: 0 }, draft({ kind: 'statement', amount: 1_800_000 })), { pending: 5, advance: 0 });
  assert.deepEqual(balanceAfter({ pending: 80_000, advance: 0 }, draft({ kind: 'deduction', amount: 5_050 })), { pending: 74_950, advance: 0 });
});

test('DATE-02 a typed day/month becomes a past India date; impossible or future dates are refused', async () => {
  const { parseDayMonth } = await import('../packages/core/src/dates.ts');
  assert.equal(parseDayMonth('5/11', '2026-11-27'), '2026-11-05');
  assert.equal(parseDayMonth(' 05-11 ', '2026-11-27'), '2026-11-05');
  assert.equal(parseDayMonth('28/11', '2026-11-27'), '2025-11-28');
  assert.equal(parseDayMonth('31/12', '2027-01-02'), '2026-12-31');
  assert.equal(parseDayMonth('31/2', '2026-11-27'), null);
  assert.equal(parseDayMonth('5', '2026-11-27'), null);
  assert.equal(parseDayMonth('हाँ', '2026-11-27'), null);
});
