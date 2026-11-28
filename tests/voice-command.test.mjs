import { missingVoiceSettings, voiceProvider } from '../supabase/functions/_shared/voiceProvider.ts';
import { openAiFailure } from '../supabase/functions/_shared/openAiFailure.ts';
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { diaryDate, diaryMonth, todayInKolkata } from '../supabase/functions/_shared/diaryDates.ts';
import { unknownCommand, voiceCommand } from '../supabase/functions/_shared/voiceCommand.ts';
import { parsePaise, workAmount } from '../packages/core/src/demoLedger.ts';
import { dailyRateForEntry, findVoiceEmployer, voiceEntryFields } from '../packages/core/src/voiceEntry.ts';

const today = '2026-11-26';
const employers = [
  { id: 'a', name: 'रमेश', rate: 80_000, opening: 0 },
  { id: 'b', name: 'Suresh', rate: 80_000, opening: 0 },
];

test('combined voice command preserves the spoken wage and payment separately', () => {
  const command = voiceCommand.parse({
    ...unknownCommand, intent: 'RECORD_WORK_AND_PAYMENT', employer_name: ' रमेश ',
    attendance: 'full', wage_rupees: 800, paid_rupees: 500, date_ref: today,
  });
  assert.deepEqual(voiceEntryFields(command, employers, today), {
    kind: 'workAndPayment', employerId: 'a', day: today, month: '', attendance: 'full',
    amount: '800', overtime: '', payment: '500',
  });
});

test('missing, archived, and ambiguous employers require an explicit choice', () => {
  assert.equal(findVoiceEmployer(' SURESH ', employers)?.id, 'b');
  assert.equal(findVoiceEmployer('रमेश', [...employers, { ...employers[0], id: 'c' }]), undefined);
  assert.equal(findVoiceEmployer('रमेश', [{ ...employers[0], archived: true }]), undefined);
  const draft = voiceEntryFields({ ...unknownCommand, intent: 'RECORD_PAYMENT', paid_rupees: 350 }, employers, today);
  assert.equal(draft.employerId, '');
  assert.equal(draft.amount, '350');
  assert.equal(voiceEntryFields(unknownCommand, employers, today), null);
});

test('explicit half-day wage round-trips in paise; employer rate stays a daily rate', () => {
  const dayWage = parsePaise('450.25');
  assert.equal(dailyRateForEntry(dayWage, 'half', true), 90_050);
  assert.equal(workAmount(dailyRateForEntry(dayWage, 'half', true), 'half', 0), 45_025);
  assert.equal(workAmount(dailyRateForEntry(80_000, 'half', false), 'half', 0), 40_000);
});

test('unsupported structure cannot become a draft and invalid money remains unconfirmable', () => {
  assert.equal(voiceCommand.safeParse({ intent: 'RECORD_PAYMENT' }).success, false);
  assert.equal(voiceCommand.safeParse({ ...unknownCommand, unsafe_field: true }).success, false);
  const draft = voiceEntryFields({ ...unknownCommand, intent: 'RECORD_WORK', overtime_rupees: 8.555 }, employers, today);
  assert.equal(parsePaise(draft.overtime), null);
});

test('Kolkata dates and last month resolve across month and year boundaries', () => {
  const local = todayInKolkata(new Date('2026-12-31T19:00:00Z'));
  assert.equal(local, '2027-01-01');
  assert.equal(diaryDate(null, local), '2027-01-01');
  assert.equal(diaryDate('yesterday', local), '2026-12-31');
  assert.equal(diaryMonth('last_month', local), '2026-12');
  assert.equal(diaryDate('2026-02-29', local), null);
  assert.equal(diaryDate('2027-01-02', local), null);
});

test('provider failures expose fixed categories without returning upstream messages', async () => {
  const error = (status, code) => Response.json({ error: { code, message: 'private input' } }, { status });
  assert.equal(await openAiFailure(error(401, 'invalid_api_key'), 'upstream'), 'providerAuthentication');
  assert.equal(await openAiFailure(error(429, 'credit_balance_exhausted'), 'parserFailed'), 'providerBilling');
  assert.equal(await openAiFailure(error(429, 'rate_limit_exceeded'), 'upstream'), 'providerRate');
  assert.equal(await openAiFailure(error(400, 'model_not_found'), 'parserFailed'), 'providerModel');
  assert.equal(await openAiFailure(error(400, 'unknown_code'), 'parserFailed'), 'parserFailed');
});

test('Foundry uses Azure routes, deployment names, and the resource key', () => {
  const settings = {
    VOICE_AI_PROVIDER: 'azure', AZURE_OPENAI_ENDPOINT: 'https://sample.openai.azure.com/openai/v1/',
    AZURE_OPENAI_API_KEY: 'resource-key', OPENAI_API_KEY: 'legacy-key',
    AZURE_OPENAI_TRANSCRIBE_DEPLOYMENT: 'speech-demo', AZURE_OPENAI_INTENT_DEPLOYMENT: 'intent-demo',
  };
  const get = (name) => settings[name];
  assert.deepEqual(voiceProvider('transcribe', get), {
    url: 'https://sample.openai.azure.com/openai/v1/audio/transcriptions?api-version=preview',
    model: 'speech-demo', headers: { 'api-key': 'resource-key' },
  });
  settings.AZURE_OPENAI_ENDPOINT = 'https://sample.services.ai.azure.com';
  delete settings.AZURE_OPENAI_API_KEY;
  assert.deepEqual(voiceProvider('parse', get), {
    url: 'https://sample.services.ai.azure.com/openai/v1/responses',
    model: 'intent-demo', headers: { 'api-key': 'legacy-key' },
  });
});

test('Azure never falls back to OpenAI for missing deployments or unsafe endpoints', () => {
  const settings = { VOICE_AI_PROVIDER: 'azure', OPENAI_API_KEY: 'existing', OPENAI_INTENT_MODEL: 'other' };
  const get = (name) => settings[name];
  assert.equal(voiceProvider('parse', get), null);
  settings.AZURE_OPENAI_INTENT_DEPLOYMENT = 'intent';
  for (const endpoint of [
    'http://sample.openai.azure.com', 'https://sample.openai.azure.com.invalid',
    'https://sample.openai.azure.com@invalid.example', 'https://sample.openai.azure.com/private',
    'https://sample.openai.azure.com:8443', 'https://sample.openai.azure.com?secret=x',
  ]) {
    settings.AZURE_OPENAI_ENDPOINT = endpoint;
    assert.equal(voiceProvider('parse', get), null);
  }
  delete settings.VOICE_AI_PROVIDER;
  assert.deepEqual(voiceProvider('parse', get), {
    url: 'https://api.openai.com/v1/responses', model: 'other', headers: { Authorization: 'Bearer existing' },
  });
});
test('SETUP-01 names the missing settings, e.g. azure chosen but only OpenAI secrets present', () => {
  const live = { VOICE_AI_PROVIDER: 'azure', OPENAI_API_KEY: 'k', OPENAI_TRANSCRIBE_MODEL: 'm', OPENAI_INTENT_MODEL: 'm' };
  const get = (name) => live[name];
  assert.equal(voiceProvider('transcribe', get), null);
  assert.deepEqual(missingVoiceSettings('transcribe', get), ['AZURE_OPENAI_ENDPOINT', 'AZURE_OPENAI_TRANSCRIBE_DEPLOYMENT']);
  assert.deepEqual(missingVoiceSettings('parse', get), ['AZURE_OPENAI_ENDPOINT', 'AZURE_OPENAI_INTENT_DEPLOYMENT']);
  // Choosing OpenAI directly with the same secrets is complete.
  live.VOICE_AI_PROVIDER = 'openai';
  assert.deepEqual(missingVoiceSettings('transcribe', get), []);
  assert.notEqual(voiceProvider('transcribe', get), null);
  live.VOICE_AI_PROVIDER = 'Azure';
  assert.deepEqual(missingVoiceSettings('parse', get), ['VOICE_AI_PROVIDER (must be "openai" or "azure")']);
});
