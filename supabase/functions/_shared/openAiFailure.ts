const billingErrors = new Set([
  'credit_balance_exhausted', 'insufficient_quota', 'organization_spend_limit_exceeded',
  'project_spend_limit_exceeded', 'organization_usage_limit_exceeded', 'billing_hard_limit_reached',
]);

export async function openAiFailure(response: Response, fallback: 'upstream' | 'parserFailed') {
  if (response.status === 401) return 'providerAuthentication';
  if (response.status === 403) return 'providerAccess';
  if (response.status === 404) return 'providerModel';
  if (response.status !== 400 && response.status !== 429) return fallback;

  const body = await response.json().catch(() => null);
  const code = body?.error?.code;
  if (billingErrors.has(code) || billingErrors.has(body?.error?.type)) return 'providerBilling';
  if (code === 'model_not_found' || code === 'unsupported_model') return 'providerModel';
  if (response.status === 429) return 'providerRate';
  return fallback;
}
