import assert from 'node:assert/strict';
import { createHash, pbkdf2Sync, randomBytes, webcrypto } from 'node:crypto';
import { test } from 'vitest';
import {
  backupPayload, checkPayload, derivedId, fromBase64, openBackup, pbkdf2Sha256, planRestore, sealBackup, sha256, toBase64,
} from '../packages/core/src/backup.ts';
import { demoDiaryData, sampleEmployers } from '../packages/core/src/demoLedger.ts';
import { utf8Encode } from '../packages/core/src/utf8.ts';

const hex = (bytes) => Buffer.from(bytes).toString('hex');
// The web app's AES-GCM (WebCrypto); the Android app uses expo-crypto with the same layout.
const aes = {
  seal: async (key, iv, plain) => new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv },
    await webcrypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']), plain)),
  open: async (key, iv, data) => new Uint8Array(await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv },
    await webcrypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']), data)),
};
const random = (size) => new Uint8Array(randomBytes(size));

test('BACKUP-01 SHA-256, PBKDF2 and base64 match the standard (and Node)', () => {
  for (const text of ['', 'abc', 'मेहनत ₹800', 'x'.repeat(1000)]) {
    assert.equal(hex(sha256(utf8Encode(text))), createHash('sha256').update(text).digest('hex'));
  }
  // RFC 7914 test vector.
  assert.equal(hex(pbkdf2Sha256(utf8Encode('passwd'), utf8Encode('salt'), 1, 64)),
    '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783');
  assert.equal(hex(pbkdf2Sha256(utf8Encode('123456'), utf8Encode('saltsalt'), 1000, 32)),
    pbkdf2Sync('123456', 'saltsalt', 1000, 32, 'sha256').toString('hex'));
  for (const size of [0, 1, 2, 3, 31]) {
    const bytes = random(size);
    assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'));
    assert.deepEqual(hex(fromBase64(toBase64(bytes))), hex(bytes));
  }
});

const entries = [
  { id: 'w1', commandId: 'c1', employerId: 'suresh', kind: 'work', day: '2026-11-01', amount: 80000, work: { attendance: 'full', rate: 80000, overtime: 0 } },
  { id: 'p1', commandId: 'c1', employerId: 'suresh', kind: 'payment', day: '2026-11-01', amount: 50000 },
  { id: 'e1', commandId: 'c2', employerId: '', kind: 'expense', day: '2026-11-02', amount: 12000, category: 'food' },
  { id: 'x1', commandId: 'c3', employerId: 'suresh', kind: 'payment', day: '2026-11-03', amount: 100, voided: true },
];
const crew = { members: [{ id: 'm1', name: 'Raju', rate: 60000 }], entries: [
  { id: 'k1', commandId: 'c9', memberId: 'm1', kind: 'work', day: '2026-11-01', attendance: 'full', amount: 60000 }] };

test('BACKUP-02 the file opens only with the right code; cancelled records are left out', { timeout: 30000 }, async () => {
  const payload = backupPayload(demoDiaryData(sampleEmployers, entries), crew, '2026-12-01');
  assert.equal(payload.entries.length, 3);
  const file = await sealBackup(payload, '482915', aes, random);
  assert.doesNotMatch(file, /suresh|Raju|80000/);
  assert.deepEqual(await openBackup(file, '482915', aes), JSON.parse(JSON.stringify(payload)));
  await assert.rejects(openBackup(file, '482916', aes));
  const parsed = JSON.parse(file);
  const data = fromBase64(parsed.data);
  data[20] ^= 1;
  await assert.rejects(openBackup(JSON.stringify({ ...parsed, data: toBase64(data) }), '482915', aes));
  await assert.rejects(sealBackup(payload, '12345', aes, random));
});

test('BACKUP-03 bad data in a file is refused before anything is saved', () => {
  const good = backupPayload(demoDiaryData(sampleEmployers, entries), crew, '2026-12-01');
  assert.doesNotThrow(() => checkPayload(good));
  assert.throws(() => checkPayload({ ...good, entries: [{ ...good.entries[0], amount: 10.5 }] }));
  assert.throws(() => checkPayload({ ...good, entries: [{ ...good.entries[2], category: 'gold' }] }));
  assert.throws(() => checkPayload({ ...good, crew: { ...good.crew, entries: [{ ...crew.entries[0], attendance: undefined }] } }));
});

test('BACKUP-04 restore: one save per command, nothing already here, stable ids for a second restore', () => {
  const payload = backupPayload(demoDiaryData(sampleEmployers, entries), crew, '2026-12-01');
  const empty = demoDiaryData([], []);
  const plan = planRestore(payload, empty, { members: [], entries: [] }, 'acct');
  assert.equal(plan.employers.length, sampleEmployers.length);
  assert.notEqual(plan.employers[0].id, sampleEmployers[0].id);
  assert.equal(plan.drafts.length, 2);
  const work = plan.drafts.find((draft) => draft.kind === 'work');
  assert.equal(work.paymentAmount, 50000);
  assert.equal(work.employerId, derivedId('suresh', 'acct'));
  assert.equal(work.id, derivedId('c1', 'acct'));
  assert.equal(plan.drafts.find((draft) => draft.kind === 'expense').employerId, '');
  assert.equal(plan.crewSaves[0].items[0].memberId, derivedId('m1', 'acct'));
  assert.deepEqual(planRestore(payload, empty, { members: [], entries: [] }, 'acct'), plan);
  // The same account still holding the records: nothing to save.
  const same = planRestore(payload, demoDiaryData(sampleEmployers, entries), crew, 'acct');
  assert.deepEqual([same.employers.length, same.members.length, same.drafts.length, same.crewSaves.length, same.skipped], [0, 0, 0, 0, 4]);
});
