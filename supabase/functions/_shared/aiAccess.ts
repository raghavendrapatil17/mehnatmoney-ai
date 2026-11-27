const responseHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey',
  'Cache-Control': 'no-store',
};

export function aiPreflight() {
  return new Response(null, { status: 204, headers: responseHeaders });
}

export function aiJson(body: object, status = 200) {
  return Response.json(body, { status, headers: responseHeaders });
}

function projectKey(): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    if (typeof keys?.default === 'string') return keys.default;
  } catch {
    // Older projects can still use their injected legacy key.
  }
  return Deno.env.get('SUPABASE_ANON_KEY');
}

export async function aiCaller(request: Request) {
  const authorization = request.headers.get('authorization');
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) {
    return { error: aiJson({ error: 'signInRequired' }, 401) } as const;
  }
  const project = Deno.env.get('SUPABASE_URL');
  const apikey = projectKey();
  if (!project || !apikey) return { error: aiJson({ error: 'configuration' }, 503) } as const;
  const headers = { apikey, authorization };
  try {
    const user = await fetch(project + '/auth/v1/user', { headers, signal: AbortSignal.timeout(5_000) });
    if (user.status === 401 || user.status === 403) {
      return { error: aiJson({ error: 'signInRequired' }, 401) } as const;
    }
    if (user.ok) return { project, headers } as const;
  } catch {
    // The caller cannot be verified while Auth is unavailable.
  }
  return { error: aiJson({ error: 'connection' }, 503) } as const;
}

export async function chargeAiQuota(caller: { project: string; headers: HeadersInit }) {
  try {
    const headers = new Headers(caller.headers);
    headers.set('content-type', 'application/json');
    const quota = await fetch(caller.project + '/rest/v1/rpc/consume_ai_quota', {
      method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(5_000),
    });
    if (quota.ok) return await quota.json() === true ? null : aiJson({ error: 'quota' }, 429);
  } catch {
    // Fail closed when the quota cannot be checked.
  }
  return aiJson({ error: 'connection' }, 503);
}
