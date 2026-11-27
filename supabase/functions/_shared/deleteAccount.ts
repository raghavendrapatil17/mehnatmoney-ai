// Deletes the caller's app data as that user, then removes their auth user with the service role.
// Kept free of Deno globals so it can be tested under Node.

type Settings = (name: string) => string | undefined;
type Fetch = typeof fetch;

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  'Cache-Control': 'no-store',
};

function json(body: object, status = 200) {
  return Response.json(body, { status, headers });
}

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

export async function deleteAccount(request: Request, settings: Settings, fetcher: Fetch = fetch): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return json({ error: 'method' }, 405);

  const authorization = request.headers.get('authorization');
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) return json({ error: 'signInRequired' }, 401);

  const project = settings('SUPABASE_URL');
  const publishable = keyFrom(settings, 'SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
  const secret = keyFrom(settings, 'SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
  if (!project || !publishable || !secret) return json({ error: 'configuration' }, 503);

  const asUser = { apikey: publishable, authorization };
  try {
    const user = await fetcher(project + '/auth/v1/user', { headers: asUser, signal: AbortSignal.timeout(5_000) });
    if (user.status === 401 || user.status === 403) return json({ error: 'signInRequired' }, 401);
    if (!user.ok) return json({ error: 'connection' }, 503);
    const id = (await user.json())?.id;
    if (typeof id !== 'string' || !uuid.test(id)) return json({ error: 'signInRequired' }, 401);

    // Runs under the user's own token, so row-level security limits it to their records.
    const data = await fetcher(project + '/rest/v1/rpc/delete_my_data', {
      method: 'POST', headers: { ...asUser, 'content-type': 'application/json' }, body: '{}',
      signal: AbortSignal.timeout(10_000),
    });
    if (!data.ok) return json({ error: 'deleteFailed' }, 502);

    const auth = await fetcher(project + '/auth/v1/admin/users/' + id, {
      method: 'DELETE', headers: { apikey: secret, authorization: 'Bearer ' + secret },
      signal: AbortSignal.timeout(10_000),
    });
    // 404 means a previous attempt already removed the login.
    if (!auth.ok && auth.status !== 404) return json({ error: 'deleteFailed' }, 502);
    return json({ deleted: true });
  } catch {
    return json({ error: 'connection' }, 503);
  }
}
