// Makes a recovery code for the signed-in worker: a new random code becomes the account's password and its hash the
// sign-in name, set with the service role (no email is sent). A new code replaces the old one. Free of Deno globals.
import { makeRecoveryCode, recoveryEmail, recoveryNameInput, toHex } from './recovery.ts';

type Settings = (name: string) => string | undefined;
type Fetch = typeof fetch;

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  'Cache-Control': 'no-store',
};

const json = (body: object, status = 200) => Response.json(body, { status, headers });

function keyFrom(settings: Settings, listName: string, legacyName: string): string | undefined {
  try {
    const keys = JSON.parse(settings(listName) ?? '{}');
    if (typeof keys?.default === 'string' && keys.default) return keys.default;
  } catch {
    // Fall back to the injected legacy key.
  }
  return settings(legacyName) || undefined;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function recoverySetup(request: Request, settings: Settings, fetcher: Fetch = fetch,
  random: (size: number) => Uint8Array = (size) => crypto.getRandomValues(new Uint8Array(size))): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return json({ error: 'method' }, 405);

  const authorization = request.headers.get('authorization');
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) return json({ error: 'signInRequired' }, 401);

  const project = settings('SUPABASE_URL');
  const publishable = keyFrom(settings, 'SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
  const secret = keyFrom(settings, 'SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
  if (!project || !publishable || !secret) return json({ error: 'configuration' }, 503);

  try {
    const user = await fetcher(project + '/auth/v1/user', { headers: { apikey: publishable, authorization }, signal: AbortSignal.timeout(5_000) });
    if (user.status === 401 || user.status === 403) return json({ error: 'signInRequired' }, 401);
    if (!user.ok) return json({ error: 'connection' }, 503);
    const id = (await user.json())?.id;
    if (typeof id !== 'string' || !uuid.test(id)) return json({ error: 'signInRequired' }, 401);

    const code = makeRecoveryCode(random(16));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(recoveryNameInput(code))));
    // Only this user's own login changes; their diary rows and row-level security are untouched.
    const update = await fetcher(project + '/auth/v1/admin/users/' + id, {
      method: 'PUT',
      headers: { apikey: secret, authorization: 'Bearer ' + secret, 'content-type': 'application/json' },
      body: JSON.stringify({ email: recoveryEmail(toHex(digest)), password: code, email_confirm: true }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!update.ok) return json({ error: 'recoveryFailed' }, 502);
    return json({ code });
  } catch {
    return json({ error: 'connection' }, 503);
  }
}
