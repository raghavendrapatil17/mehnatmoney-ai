type Settings = (name: string) => string | undefined;
type Task = 'transcribe' | 'parse';

const paths = { transcribe: 'audio/transcriptions', parse: 'responses' };
const openAiModels = { transcribe: 'OPENAI_TRANSCRIBE_MODEL', parse: 'OPENAI_INTENT_MODEL' };
const azureModels = { transcribe: 'AZURE_OPENAI_TRANSCRIBE_DEPLOYMENT', parse: 'AZURE_OPENAI_INTENT_DEPLOYMENT' };

function azureOrigin(value: string) {
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) {
    return null;
  }
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.(?:openai\.azure\.com|services\.ai\.azure\.com)$/.test(url.hostname)) {
    return null;
  }
  return ['/', '/openai/v1', '/openai/v1/'].includes(url.pathname) ? url.origin : null;
}

/**
 * Names (never values) of the settings that stop voiceProvider from working, for the function logs.
 * Empty when the provider is fully configured.
 */
export function missingVoiceSettings(task: Task, settings: Settings): string[] {
  const get = (name: string) => settings(name)?.trim() || undefined;
  const provider = get('VOICE_AI_PROVIDER') ?? 'openai';
  if (provider === 'openai') {
    return ['OPENAI_API_KEY', openAiModels[task]].filter((name) => !get(name));
  }
  if (provider !== 'azure') return ['VOICE_AI_PROVIDER (must be "openai" or "azure")'];
  const missing = [azureModels[task]].filter((name) => !get(name));
  const endpoint = get('AZURE_OPENAI_ENDPOINT');
  if (!endpoint) missing.unshift('AZURE_OPENAI_ENDPOINT');
  else if (!azureOrigin(endpoint)) missing.unshift('AZURE_OPENAI_ENDPOINT (must be https://<resource>.openai.azure.com)');
  if (!get('AZURE_OPENAI_API_KEY') && !get('OPENAI_API_KEY')) missing.push('AZURE_OPENAI_API_KEY');
  return missing;
}

export function voiceProvider(task: Task, settings: Settings): { model: string; url: string; headers: Record<string, string> } | null {
  const get = (name: string) => settings(name)?.trim() || undefined;
  const provider = get('VOICE_AI_PROVIDER') ?? 'openai';

  if (provider === 'openai') {
    const model = get(openAiModels[task]);
    const key = get('OPENAI_API_KEY');
    if (!key || !model) return null;
    return { model, url: 'https://api.openai.com/v1/' + paths[task], headers: { Authorization: 'Bearer ' + key } };
  }

  if (provider !== 'azure') return null;
  const endpoint = get('AZURE_OPENAI_ENDPOINT');
  const origin = endpoint ? azureOrigin(endpoint) : null;
  const model = get(azureModels[task]);
  // During migration, the existing secret may already contain the Foundry resource key.
  const key = get('AZURE_OPENAI_API_KEY') ?? get('OPENAI_API_KEY');
  if (!origin || !key || !model) return null;
  const path = paths[task] + (task === 'transcribe' ? '?api-version=preview' : '');
  return { model, url: origin + '/openai/v1/' + path, headers: { 'api-key': key } };
}
