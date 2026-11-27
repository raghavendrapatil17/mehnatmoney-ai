import assert from 'node:assert/strict';
import { test } from 'vitest';
import { deleteAccount } from '../supabase/functions/_shared/deleteAccount.ts';

const userId = '11111111-2222-4333-8444-555555555555';
const env = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: 'sb_publishable_x' }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_x' }),
};
const settings = (name) => env[name];
const post = (headers = { authorization: 'Bearer user-token' }) =>
  new Request('https://fn.example/delete-account', { method: 'POST', headers });

function fakeFetch(responses) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', headers: init.headers });
    const path = new URL(url).pathname;
    const make = responses[path.startsWith('/auth/v1/admin/') ? 'admin' : path];
    return make ? make() : new Response(null, { status: 500 });
  };
  return { calls, fetcher };
}

const ok = {
  '/auth/v1/user': () => Response.json({ id: userId }),
  '/rest/v1/rpc/delete_my_data': () => new Response(null, { status: 204 }),
  admin: () => Response.json({}),
};

test('PRIV-02 deletes data as the user first, then the login with the service key', async () => {
  const { calls, fetcher } = fakeFetch(ok);
  const response = await deleteAccount(post(), settings, fetcher);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true });
  assert.deepEqual(calls.map((call) => call.method + ' ' + new URL(call.url).pathname), [
    'GET /auth/v1/user', 'POST /rest/v1/rpc/delete_my_data', 'DELETE /auth/v1/admin/users/' + userId,
  ]);
  assert.equal(calls[1].headers.authorization, 'Bearer user-token');
  assert.equal(calls[1].headers.apikey, 'sb_publishable_x');
  assert.equal(calls[2].headers.apikey, 'sb_secret_x');
});

test('PRIV-02 refuses unsigned callers and never touches the admin API', async () => {
  const { calls, fetcher } = fakeFetch({ ...ok, '/auth/v1/user': () => new Response(null, { status: 401 }) });
  assert.equal((await deleteAccount(post({}), settings, fetcher)).status, 401);
  assert.equal((await deleteAccount(post(), settings, fetcher)).status, 401);
  assert.ok(calls.every((call) => !call.url.includes('/admin/')));
});

test('PRIV-02 keeps the login when data deletion fails, and a retry finishes the job', async () => {
  const failing = fakeFetch({ ...ok, '/rest/v1/rpc/delete_my_data': () => new Response(null, { status: 500 }) });
  const first = await deleteAccount(post(), settings, failing.fetcher);
  assert.equal(first.status, 502);
  assert.ok(failing.calls.every((call) => !call.url.includes('/admin/')));

  const gone = fakeFetch({ ...ok, admin: () => new Response(null, { status: 404 }) });
  assert.equal((await deleteAccount(post(), settings, gone.fetcher)).status, 200);
});

test('PRIV-02 reports missing server configuration without calling out', async () => {
  const { calls, fetcher } = fakeFetch(ok);
  const response = await deleteAccount(post(), (name) => name === 'SUPABASE_URL' ? env.SUPABASE_URL : undefined, fetcher);
  assert.equal(response.status, 503);
  assert.equal(calls.length, 0);
});
