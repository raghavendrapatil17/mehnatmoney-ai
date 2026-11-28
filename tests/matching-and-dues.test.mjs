import assert from 'node:assert/strict';
import { test } from 'vitest';
import { matchVoiceEmployer, nameKey } from '../packages/core/src/voiceEntry.ts';
import { demoDiaryData, lastUndoable, workDues } from '../packages/core/src/demoLedger.ts';

const employer = (id, name) => ({ id, name, rate: 80_000, opening: 0 });

test('NAME-01 Hindi and English spellings of the same name match', () => {
  for (const [hindi, english] of [['रमेश', 'Ramesh'], ['सुरेश', 'Suresh'], ['महेश', 'Mahesh'], ['अनिल', 'Anil'],
    ['श्याम', 'Shyam'], ['राजू', 'Raju'], ['चंदू', 'Chandu'], ['विकास', 'Wikas']]) {
    assert.equal(nameKey(hindi), nameKey(english), hindi + ' / ' + english);
  }
  assert.notEqual(nameKey('रमेश्वर'), nameKey('Ramesh'));
  assert.notEqual(nameKey('Suresh'), nameKey('Ramesh'));
});

test('NAME-02 spoken names match across scripts, and the sample label is ignored', () => {
  const employers = [employer('a', 'रमेश'), employer('b', 'Suresh (sample)')];
  assert.equal(matchVoiceEmployer('Ramesh', employers).employer?.id, 'a');
  assert.equal(matchVoiceEmployer('सुरेश', employers).employer?.id, 'b');
  assert.equal(matchVoiceEmployer('Mahesh', employers).employer, undefined);
  assert.deepEqual(matchVoiceEmployer('Mahesh', employers).candidates, []);
});

test('UI-04 two employers called Ramesh: no guess, both offered', () => {
  const employers = [employer('a', 'रमेश'), employer('b', 'Ramesh'), employer('c', 'Suresh')];
  const match = matchVoiceEmployer('Ramesh ji', employers);
  assert.equal(match.employer, undefined);
  const both = matchVoiceEmployer('रमेश', [employer('a', 'Ramesh'), employer('b', 'Ramesh')]);
  assert.equal(both.employer, undefined);
  assert.deepEqual(both.candidates.map((item) => item.id), ['a', 'b']);
  // An exact spelling beats a sound-alike.
  assert.equal(matchVoiceEmployer('Ramesh', employers).employer?.id, 'b');
  // Archived employers are never matched.
  assert.equal(matchVoiceEmployer('Ramesh', [{ ...employer('a', 'Ramesh'), archived: true }]).employer, undefined);
});

test('CALC-05 (demo) payments clear the opening balance, then the oldest days, like work_log_dues', () => {
  const boss = { ...employer('a', 'A'), opening: 10_000 };
  const entries = [
    { id: 'w3', employerId: 'a', kind: 'work', day: '2026-10-03', amount: 80_000 },
    { id: 'w1', employerId: 'a', kind: 'work', day: '2026-10-01', amount: 80_000 },
    { id: 'w2', employerId: 'a', kind: 'work', day: '2026-10-02', amount: 80_000 },
    { id: 'p', employerId: 'a', kind: 'payment', day: '2026-10-04', amount: 130_000 },
    { id: 'x', employerId: 'b', kind: 'payment', day: '2026-10-04', amount: 999_999 },
  ];
  assert.deepEqual(workDues(boss, entries).map((due) => [due.day, due.due]),
    [['2026-10-01', 0], ['2026-10-02', 40_000], ['2026-10-03', 80_000]]);
  const data = demoDiaryData([boss], entries);
  assert.deepEqual(data.balances.a, { pending: 120_000, advance: 0 });
  assert.equal(data.dues.reduce((sum, due) => sum + due.due, 0), 120_000);
});

test('CALC-07 (demo) a held advance and a negative opening balance leave nothing unpaid', () => {
  const boss = { ...employer('a', 'A'), opening: -50_000 };
  const entries = [{ id: 'w', employerId: 'a', kind: 'work', day: '2026-10-01', amount: 40_000 }];
  assert.deepEqual(workDues(boss, entries).map((due) => due.due), [0]);
  assert.deepEqual(demoDiaryData([boss], entries).balances.a, { pending: 0, advance: 10_000 });
});

test('R9 undo offers only the latest confirmed command, never sample rows or older entries', () => {
  const entries = [
    { id: 's', employerId: 'a', kind: 'work', day: '2026-10-01', amount: 1, sample: true },
    { id: 'old', employerId: 'a', kind: 'work', day: '2026-10-02', amount: 1, commandId: 'c1' },
    { id: 'new', employerId: 'a', kind: 'payment', day: '2026-10-03', amount: 1, commandId: 'c2' },
  ];
  assert.equal(lastUndoable(entries)?.id, 'new');
  assert.equal(lastUndoable([...entries.slice(0, 2), { ...entries[2], voided: true }]), undefined);
  assert.equal(lastUndoable([entries[0]]), undefined);
});
