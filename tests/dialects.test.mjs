import assert from 'node:assert/strict';
import { test } from 'vitest';
import { sampleEmployers } from '../packages/core/src/demoLedger.ts';
import { understand } from '../packages/core/src/ruleParser.ts';
import { listenLocale, setSpeakingLanguage, speakingLanguage } from '../packages/core/src/speechInput.ts';
import { matchVoiceEmployer } from '../packages/core/src/voiceEntry.ts';

const options = { today: '2026-11-26', employers: sampleEmployers };
const fields = (text) => {
  const c = understand(text, options);
  return [c.intent, c.employer_name && matchVoiceEmployer(c.employer_name, sampleEmployers).employer?.id, c.wage_rupees, c.paid_rupees, c.date_ref];
};

test('DIALECT-01 Bhojpuri and Rajasthani words through Hindi speech', () => {
  assert.deepEqual(fields('सुरेश आजु 500 रुपिया दिहलस'), ['RECORD_PAYMENT', 'suresh', null, 500, '2026-11-26']);
  assert.deepEqual(fields('सुरेश काल्ह 300 रुपिया देलस'), ['RECORD_PAYMENT', 'suresh', null, 300, '2026-11-25']);
  assert.deepEqual(fields('सुरेश कालै 400 रिपिया दियो'), ['RECORD_PAYMENT', 'suresh', null, 400, '2026-11-25']);
  assert.equal(understand('हमरा कनै केतना पइसा बा', options).intent, 'GET_CASH');
});

test('DIALECT-02 Gujarati, Punjabi and Odia: payments, digits in their own scripts, and names', () => {
  assert.deepEqual(fields('આજે સુરેશે ૫૦૦ રૂપિયા આપ્યા').slice(0, 4), ['RECORD_PAYMENT', 'suresh', null, 500]);
  assert.deepEqual(fields('ਅੱਜ ਸੁਰੇਸ਼ ਨੇ ੫੦੦ ਰੁਪਏ ਦਿੱਤੇ').slice(0, 4), ['RECORD_PAYMENT', 'suresh', null, 500]);
  assert.deepEqual(fields('ଆଜି ସୁରେଶ ୫୦୦ ଟଙ୍କା ଦେଲେ').slice(0, 4), ['RECORD_PAYMENT', 'suresh', null, 500]);
  const spent = understand('ગઈકાલે 200 રૂપિયા ખર્ચ', options);
  assert.deepEqual([spent.intent, spent.spent_rupees, spent.date_ref], ['RECORD_EXPENSE', 200, '2026-11-25']);
});

test('DIALECT-03 speech can listen in Gujarati, Punjabi or Odia while the app stays in its language', () => {
  assert.equal(listenLocale('hi'), 'hi-IN');
  setSpeakingLanguage('gu');
  assert.equal(listenLocale('hi'), 'gu-IN');
  setSpeakingLanguage('xx');
  assert.equal(speakingLanguage(), null);
  assert.equal(listenLocale('en'), 'en-IN');
});
