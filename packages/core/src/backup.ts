// Backup file (item 14): the worker's records, encrypted with a backup code they choose, saved wherever they like
// (Google Drive, WhatsApp, the phone). The key comes from the code by PBKDF2-HMAC-SHA256; the data is sealed with
// AES-256-GCM. Each app supplies AES-GCM (WebCrypto on the web, expo-crypto on Android); everything else is here,
// so a file made on one opens on the other. Restoring goes through save_entry like any confirmed entry (rule 4).
import type { CrewAttendance, CrewData, CrewEntry, CrewMember } from './crew.ts';
import type { DiaryData, Employer, Entry, ExpenseCategory, WorkDetails } from './demoLedger.ts';
import { expenseCategories } from './demoLedger.ts';
import { utf8Decode, utf8Encode } from './utf8.ts';

// ---------- SHA-256, HMAC and PBKDF2 (FIPS 180-4, RFC 2104, RFC 8018) ----------

const K = Uint32Array.from([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
  0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
  0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(message: Uint8Array): Uint8Array {
  const length = message.length;
  const padded = new Uint8Array(((length + 9 + 63) >> 6) << 6);
  padded.set(message);
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(length / 0x20000000));
  view.setUint32(padded.length - 4, (length << 3) >>> 0);
  const h = Uint32Array.from([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (hh + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  h.forEach((value, i) => outView.setUint32(i * 4, value));
  return out;
}

function concat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function hmacSha256(key: Uint8Array, message: Uint8Array) {
  const block = new Uint8Array(64);
  block.set(key.length > 64 ? sha256(key) : key);
  const inner = block.map((byte) => byte ^ 0x36);
  const outer = block.map((byte) => byte ^ 0x5c);
  return sha256(concat(outer, sha256(concat(inner, message))));
}

const IV = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

/** One SHA-256 compression of the 16 words in w[0..15] into state (w is scratch space of 64 words). */
function compress(state: Uint32Array, w: Uint32Array) {
  for (let i = 16; i < 64; i++) {
    const a = w[i - 15], b = w[i - 2];
    w[i] = (w[i - 16] + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + w[i - 7]
      + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10))) | 0;
  }
  let a = state[0], b = state[1], c = state[2], d = state[3], e = state[4], f = state[5], g = state[6], h = state[7];
  for (let i = 0; i < 64; i++) {
    const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
    const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  state[0] += a; state[1] += b; state[2] += c; state[3] += d; state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

/**
 * PBKDF2-HMAC-SHA256. The HMAC pads are hashed once and every iteration works on 32-bit words without
 * allocating, which keeps it fast enough on the phone's JavaScript engine.
 */
export function pbkdf2Sha256(password: Uint8Array, salt: Uint8Array, iterations: number, length: number) {
  const block = new Uint8Array(64);
  block.set(password.length > 64 ? sha256(password) : password);
  const w = new Uint32Array(64);
  const padState = (xor: number) => {
    const state = Uint32Array.from(IV);
    for (let i = 0; i < 16; i++) w[i] = ((block[i * 4] ^ xor) << 24) | ((block[i * 4 + 1] ^ xor) << 16) | ((block[i * 4 + 2] ^ xor) << 8) | (block[i * 4 + 3] ^ xor);
    compress(state, w);
    return state;
  };
  const inner = padState(0x36);
  const outer = padState(0x5c);
  const state = new Uint32Array(8);
  const u = new Uint32Array(8);
  const t = new Uint32Array(8);
  // HMAC of a 32-byte message (one 64-byte block after the pad): message, 0x80, zeros, length 768 bits.
  const finish = (from: Uint32Array, words: Uint32Array) => {
    state.set(from);
    w.set(words);
    w[8] = 0x80000000;
    w.fill(0, 9, 15);
    w[15] = 768;
    compress(state, w);
  };
  const out = new Uint8Array(length);
  for (let blockIndex = 1, at = 0; at < length; blockIndex++) {
    // First round: HMAC(password, salt || blockIndex), done with the byte version.
    const first = hmacSha256(password, concat(salt, new Uint8Array([blockIndex >>> 24, (blockIndex >>> 16) & 255, (blockIndex >>> 8) & 255, blockIndex & 255])));
    for (let i = 0; i < 8; i++) u[i] = (first[i * 4] << 24) | (first[i * 4 + 1] << 16) | (first[i * 4 + 2] << 8) | first[i * 4 + 3];
    t.set(u);
    for (let round = 1; round < iterations; round++) {
      finish(inner, u);
      u.set(state);
      finish(outer, u);
      u.set(state);
      for (let i = 0; i < 8; i++) t[i] ^= u[i];
    }
    for (let i = 0; i < 8 && at < length; i++) {
      for (let shift = 24; shift >= 0 && at < length; shift -= 8) out[at++] = (t[i] >>> shift) & 255;
    }
  }
  return out;
}

// ---------- Base64 ----------

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes: Uint8Array) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += alphabet[n >> 18] + alphabet[(n >> 12) & 63] + (i + 1 < bytes.length ? alphabet[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? alphabet[n & 63] : '=');
  }
  return out;
}

export function fromBase64(text: string) {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor(clean.length * 3 / 4));
  let bits = 0, value = 0, at = 0;
  for (const char of clean) {
    value = (value << 6) | alphabet.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (value >> bits) & 255;
    }
  }
  return out.subarray(0, at);
}

// ---------- The backup file ----------

export const BACKUP_ITERATIONS = 50_000;

/** AES-256-GCM, supplied by each app. `seal` returns ciphertext followed by the 16-byte tag. */
export type Aes = {
  seal: (key: Uint8Array, iv: Uint8Array, plain: Uint8Array) => Promise<Uint8Array>;
  open: (key: Uint8Array, iv: Uint8Array, sealed: Uint8Array) => Promise<Uint8Array>;
};

export const validBackupCode = (code: string) => /^\d{6,12}$/.test(code);

/** Turns the payload into the file text, using a fresh salt and nonce. */
export async function sealBackup(payload: BackupPayload, code: string, aes: Aes, random: (size: number) => Uint8Array) {
  if (!validBackupCode(code)) throw new Error('backup code must be 6 to 12 digits');
  const salt = random(16);
  const iv = random(12);
  const key = pbkdf2Sha256(utf8Encode(code), salt, BACKUP_ITERATIONS, 32);
  const sealed = await aes.seal(key, iv, utf8Encode(JSON.stringify(payload)));
  return JSON.stringify({ app: 'mehnatmoney', v: 1, kdf: 'pbkdf2-sha256', iter: BACKUP_ITERATIONS, salt: toBase64(salt), data: toBase64(concat(iv, sealed)) });
}

/** Opens the file text with the code. Throws if the file or the code is wrong. */
export async function openBackup(fileText: string, code: string, aes: Aes): Promise<BackupPayload> {
  const file = JSON.parse(fileText) as { app?: string; v?: number; kdf?: string; iter?: number; salt?: string; data?: string };
  if (file.app !== 'mehnatmoney' || file.v !== 1 || file.kdf !== 'pbkdf2-sha256' || typeof file.salt !== 'string' || typeof file.data !== 'string'
    || !Number.isInteger(file.iter) || file.iter! < 10_000 || file.iter! > 1_000_000) throw new Error('not a backup file');
  const data = fromBase64(file.data);
  const key = pbkdf2Sha256(utf8Encode(code), fromBase64(file.salt), file.iter!, 32);
  const plain = await aes.open(key, data.subarray(0, 12), data.subarray(12));
  return checkPayload(JSON.parse(utf8Decode(plain)));
}

export type BackupPayload = {
  made: string;
  employers: Employer[];
  entries: Entry[];
  crew: CrewData;
};

/** What goes in the file: employers, and live (not cancelled, not sample) records. */
export function backupPayload(data: DiaryData, crew: CrewData, made: string): BackupPayload {
  return {
    made,
    employers: data.employers.map(({ id, name, rate, opening, period, advanceCut }) => ({ id, name, rate, opening, period, advanceCut })),
    entries: data.entries.filter((entry) => !entry.voided && !entry.sample && !entry.pending).map(({ id, employerId, kind, day, amount, commandId, category, work, party, goods }) =>
      ({ id, employerId, kind, day, amount, commandId, category, work, party, goods })),
    crew: {
      members: crew.members.map(({ id, name, rate }) => ({ id, name, rate })),
      entries: crew.entries.filter((entry) => !entry.voided).map(({ id, memberId, commandId, kind, day, attendance, amount }) =>
        ({ id, memberId, commandId, kind, day, attendance, amount })),
    },
  };
}

const paise = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 1_000_000_000;
const isDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isText = (value: unknown, max = 200) => typeof value === 'string' && value.length <= max;

/** The file is data from outside the app: every field is checked before anything is saved. */
export function checkPayload(raw: unknown): BackupPayload {
  const fail = () => { throw new Error('bad backup data'); };
  const value = raw as BackupPayload;
  if (!value || typeof value !== 'object' || !isText(value.made, 40) || !Array.isArray(value.employers) || !Array.isArray(value.entries)
    || !value.crew || !Array.isArray(value.crew.members) || !Array.isArray(value.crew.entries)) fail();
  for (const employer of value.employers) {
    if (!isText(employer.id, 64) || !isText(employer.name, 80) || !employer.name.trim() || !paise(employer.rate)
      || !Number.isSafeInteger(employer.opening) || Math.abs(employer.opening) > 1_000_000_000
      || (employer.period !== undefined && !['day', 'week', 'month'].includes(employer.period))
      || (employer.advanceCut !== undefined && !paise(employer.advanceCut))) fail();
  }
  // Money added ('income') and udhaar ('borrow', 'repay') are part of the diary too.
  const kinds = ['work', 'payment', 'advance', 'deduction', 'statement', 'expense', 'income', 'borrow', 'repay'];
  for (const entry of value.entries) {
    if (!isText(entry.id, 64) || !isText(entry.employerId, 64) || !kinds.includes(entry.kind) || !isDay(entry.day) || !paise(entry.amount)
      || (entry.commandId != null && !isText(entry.commandId, 64))
      || (entry.category !== undefined && !(expenseCategories as readonly string[]).includes(entry.category))
      || ((entry.kind === 'borrow' || entry.kind === 'repay') !== (entry.party !== undefined))
      || (entry.party !== undefined && (!isText(entry.party, 80) || !entry.party.trim()))
      || (entry.goods !== undefined && (typeof entry.goods !== 'boolean' || (entry.goods && entry.kind !== 'borrow')))) fail();
    const work = entry.work as WorkDetails | undefined;
    if (entry.kind === 'work' && (!work || !['full', 'half', 'absent'].includes(work.attendance) || !paise(work.rate) || !paise(work.overtime)
      || (work.basis !== undefined && !['day', 'piece', 'hour'].includes(work.basis)))) fail();
  }
  for (const member of value.crew.members) if (!isText(member.id, 64) || !isText(member.name, 80) || !member.name.trim() || !paise(member.rate)) fail();
  for (const entry of value.crew.entries) {
    if (!isText(entry.memberId, 64) || !['work', 'payment'].includes(entry.kind) || !isDay(entry.day) || !paise(entry.amount)
      || (entry.kind === 'work') !== ['full', 'half', 'absent'].includes(entry.attendance as string)) fail();
  }
  return value;
}

/** A UUID made from two strings, so the same backup restored twice into one account gets the same ids. */
export function derivedId(original: string, account: string) {
  const bytes = sha256(utf8Encode(original + ':' + account)).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The tab-only demo: the backup's records added to the in-memory diary. */
export function restoreIntoDemo(backup: BackupPayload, employers: Employer[], entries: Entry[], current: DiaryData) {
  const plan = planRestore(backup, current, { members: [], entries: [] }, 'demo');
  const additions: Entry[] = plan.drafts.flatMap((draft) => {
    const { id, employerId, kind, day, amount, work, category, party, goods, paymentAmount } = draft;
    const rows: Entry[] = [{ id, employerId, kind, day, amount, work, category, party, goods, commandId: id }];
    if (paymentAmount !== undefined) rows.push({ id: id + '-payment', commandId: id, employerId, kind: 'payment', day, amount: paymentAmount });
    return rows;
  });
  return {
    employers: [...employers, ...plan.employers], entries: [...entries, ...additions],
    counts: { employers: plan.employers.length, entries: plan.drafts.length, skipped: plan.skipped },
  };
}

export type RestoreDraft = Entry & { source: 'tap'; work?: WorkDetails; paymentAmount?: number; category?: ExpenseCategory };

/**
 * What to save to bring the backup into this account. Records whose command is already here are skipped.
 * Everything else gets ids derived from the original and the account, so a second restore saves nothing twice
 * (save_entry ignores a repeated key) and ids never clash with another account's.
 */
export function planRestore(backup: BackupPayload, current: DiaryData, crew: CrewData, account: string) {
  const knownEmployers = new Set(current.employers.map((employer) => employer.id));
  const knownCommands = new Set([...current.entries, ...crew.entries].map((entry) => entry.commandId).filter(Boolean));
  const knownMembers = new Set(crew.members.map((member) => member.id));
  const employerId = (id: string) => !id || knownEmployers.has(id) ? id : derivedId(id, account);
  const memberId = (id: string) => knownMembers.has(id) ? id : derivedId(id, account);
  const employers = backup.employers.filter((employer) => !knownEmployers.has(employer.id))
    .map((employer) => ({ ...employer, id: employerId(employer.id) }));
  const members: CrewMember[] = backup.crew.members.filter((member) => !knownMembers.has(member.id))
    .map((member) => ({ ...member, id: memberId(member.id) }));

  // Records saved together (work and payment on one tap) share a command and go back as one save.
  const groups = new Map<string, Entry[]>();
  for (const entry of backup.entries) {
    const key = entry.commandId ?? entry.id;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  let skipped = 0;
  const drafts: RestoreDraft[] = [];
  for (const [command, group] of groups) {
    if (knownCommands.has(command)) {
      skipped += group.length;
      continue;
    }
    const work = group.find((entry) => entry.kind === 'work');
    const payment = group.find((entry) => entry.kind === 'payment');
    const base = { source: 'tap' as const, id: derivedId(command, account) };
    if (work && payment && group.length === 2) {
      drafts.push({ ...work, ...base, employerId: employerId(work.employerId), paymentAmount: payment.amount });
      continue;
    }
    group.forEach((entry, index) => drafts.push({ ...entry, ...base, id: index ? derivedId(command + '#' + index, account) : base.id,
      employerId: employerId(entry.employerId) }));
  }
  const crewGroups = new Map<string, CrewEntry[]>();
  for (const entry of backup.crew.entries) {
    const key = entry.commandId ?? entry.id;
    crewGroups.set(key, [...(crewGroups.get(key) ?? []), entry]);
  }
  const crewSaves: { key: string; items: { memberId: string; kind: 'work' | 'payment'; day: string; attendance?: CrewAttendance; amount: number }[] }[] = [];
  for (const [command, group] of crewGroups) {
    if (knownCommands.has(command)) {
      skipped += group.length;
      continue;
    }
    crewSaves.push({ key: derivedId(command, account), items: group.map((entry) => ({
      memberId: memberId(entry.memberId), kind: entry.kind, day: entry.day, attendance: entry.attendance, amount: entry.amount,
    })) });
  }
  return { employers, members, drafts, crewSaves, skipped };
}
