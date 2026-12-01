import assert from 'node:assert/strict';
import { test } from 'vitest';
import { amountToPaise, findDay, paiseToField, readScan, westernDigits } from '../packages/core/src/scan.ts';

const today = '2026-11-26';

test('SCAN-01 amounts become whole paise from the digits, never through decimals', () => {
  assert.equal(amountToPaise('1,250.50'), 125050);
  assert.equal(amountToPaise('0.1'), 10);
  assert.equal(amountToPaise('800'), 80000);
  assert.equal(amountToPaise('12.345'), null);
  assert.equal(amountToPaise('0'), null);
  assert.equal(paiseToField(125050), '1250.50');
  assert.equal(paiseToField(80000), '800');
  assert.equal(westernDigits('२५/११ ८००'), '25/11 800');
});

test('SCAN-02 dates: day first, no future dates, a missing year is the latest past one', () => {
  assert.equal(findDay('Date: 05/11/2026', today), '2026-11-05');
  assert.equal(findDay('5-11-26', today), '2026-11-05');
  assert.equal(findDay('28/11', today), '2025-11-28');
  assert.equal(findDay('31/02/2026', today), null);
  assert.equal(findDay('01/12/2026', today), null);
});

test('SCAN-03 a bill gives its total, date and a likely category', () => {
  const lines = ['Sharma Medical Store', 'Date 20/11/2026', 'Paracetamol tab 2 x 15.00 30.00', 'Cough syrup 95.50', 'TOTAL Rs. 125.50'];
  assert.deepEqual(readScan(lines, 'bill', today), [{ day: '2026-11-20', amount: 12550, text: 'TOTAL Rs. 125.50', category: 'health' }]);
  assert.deepEqual(readScan(['Kirana', 'atta 250', 'oil 180'], 'bill', today)[0].amount, 25000);
  assert.deepEqual(readScan(['no numbers here'], 'bill', today), []);
});

test('SCAN-04 a register gives one line per dated row with an amount; a slip gives the net pay', () => {
  const register = ['नाम: रवि', '२१/११/२०२६ हाज़िर ८००', '22/11/2026 P 800', '23/11/2026 A', '24/11/2026 आधा 400'];
  assert.deepEqual(readScan(register, 'register', today).map((line) => [line.day, line.amount]),
    [['2026-11-21', 80000], ['2026-11-22', 80000], ['2026-11-24', 40000]]);
  const slip = ['ABC Builders', 'Pay slip 15/11/2026', 'Days 24', 'Gross total 19,200', 'Advance cut 2,000', 'Net pay ₹17,200/-'];
  assert.deepEqual(readScan(slip, 'slip', today).map((line) => [line.day, line.amount]), [['2026-11-15', 1720000]]);
});
