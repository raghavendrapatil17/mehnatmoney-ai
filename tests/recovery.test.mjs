import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'vitest';
import { makeRecoveryCode, readRecoveryCode, recoveryEmail, recoveryNameInput, showRecoveryCode } from '../supabase/functions/_shared/recovery.ts';
import { recoverySetup } from '../supabase/functions/_shared/recoverySetup.ts';
import { recoveryEmailFor } from '../packages/core/src/diaryApi.ts';

const userId = '11111111-2222-4333-8444-555555555555';
const env = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: 'sb_publishable_x' }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_x' }),
};
const post = (headers = { authorization: 'Bearer user-token' }) => new Request('https://fn.example/recovery-code', { method: 'POST', headers });

test('RECOVER-01 codes: 16 easy characters, read back however they are typed, shown in groups of four', () => {
  const code = makeRecoveryCode(Uint8Array.from({ length: 16 }, (_, i) => i * 17));
  assert.match(code, /^[2-9A-HJ-NP-Z]{16}$/);
  assert.equal(readRecoveryCode(showRecoveryCode(code).toLowerCase()), code);
  assert.equal(readRecoveryCode(' ' + showRecoveryCode(code).replace(/-/g, ' ') + ' '), code);
  assert.equal(readRecoveryCode(code.slice(0, 15)), null);
  assert.equal(readRecoveryCode('O' + code.slice(1)), null);
  assert.equal(showRecoveryCode('ABCDEFGHJKLMNPQR'), 'ABCD-EFGH-JKLM-NPQR');
});

test('RECOVER-02 the phone works out the same sign-in name as the server', () => {
  const code = 'ABCDEFGHJKLMNPQR';
  const serverHex = createHash('sha256').update(recoveryNameInput(code)).digest('hex');
  assert.equal(recoveryEmailFor(code), recoveryEmail(serverHex));
  assert.match(recoveryEmailFor(code), /^r[0-9a-f]{32}@recovery\.mehnatmoney\.app$/);
});

test('RECOVER-03 the server checks the user, then changes only that user\'s login with the service key', async () => {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ path: new URL(url).pathname, method: init.method ?? 'GET', headers: init.headers, body: init.body });
    if (new URL(url).pathname === '/auth/v1/user') return Response.json({ id: userId });
    return Response.json({});
  };
  const response = await recoverySetup(post(), (name) => env[name], fetcher, (size) => new Uint8Array(size).fill(5));
  assert.equal(response.status, 200);
  const { code } = await response.json();
  assert.equal(code, '7'.repeat(16));
  assert.deepEqual(calls.map((call) => call.method + ' ' + call.path), ['GET /auth/v1/user', 'PUT /auth/v1/admin/users/' + userId]);
  assert.equal(calls[0].headers.authorization, 'Bearer user-token');
  assert.equal(calls[1].headers.apikey, 'sb_secret_x');
  assert.deepEqual(JSON.parse(calls[1].body), { email: recoveryEmailFor(code), password: code, email_confirm: true });
});

test('RECOVER-04 no token or a bad token never reaches the admin API', async () => {
  const calls = [];
  const fetcher = async (url) => {
    calls.push(new URL(url).pathname);
    return new Response(null, { status: 401 });
  };
  assert.equal((await recoverySetup(post({}), (name) => env[name], fetcher)).status, 401);
  assert.equal((await recoverySetup(post(), (name) => env[name], fetcher)).status, 401);
  assert.deepEqual(calls, ['/auth/v1/user']);
});
