import assert from 'node:assert/strict';
import { test } from 'vitest';
import { sampleEmployers } from '../packages/core/src/demoLedger.ts';
import { asLanguage, formatMoney, locale } from '../packages/core/src/format.ts';
import { understand } from '../packages/core/src/ruleParser.ts';
import { matchVoiceEmployer } from '../packages/core/src/voiceEntry.ts';
import { readAnswer } from '../packages/core/src/yesNo.ts';

const options = { today: '2026-11-26', employers: sampleEmployers };
const fields = (text) => {
  const c = understand(text, options);
  return [c.intent, c.employer_name && matchVoiceEmployer(c.employer_name, sampleEmployers).employer?.id, c.wage_rupees, c.paid_rupees];
};

test('LANG-02 Tamil, Telugu, Marathi and Bengali: locales, names and money', () => {
  assert.deepEqual(['ta', 'te', 'mr', 'bn'].map(asLanguage), ['ta', 'te', 'mr', 'bn']);
  assert.equal(asLanguage('xx'), 'hi');
  assert.equal(locale('ta'), 'ta-IN');
  assert.match(formatMoney(80000, 'bn'), /800/);
  // A name said in any Indian script finds the employer saved in another.
  for (const name of ['ரமேஷ்', 'రమేష్', 'रमेश', 'রমেশ']) assert.equal(matchVoiceEmployer(name, sampleEmployers).employer?.id, 'ramesh', name);
});

test('LANG-03 a work day with wage and payment in each new language', () => {
  assert.deepEqual(fields('இன்று ரமேஷ் வேலை கூலி 800 ரூபாய் 500 கிடைத்தது'), ['RECORD_WORK_AND_PAYMENT', 'ramesh', 800, 500]);
  assert.deepEqual(fields('ఈరోజు రమేష్ దగ్గర పని చేశాను కూలి 800 రూపాయలు 500 వచ్చింది'), ['RECORD_WORK_AND_PAYMENT', 'ramesh', 800, 500]);
  assert.deepEqual(fields('आज रमेशकडे काम केले मजुरी 800 रुपये 500 मिळाले'), ['RECORD_WORK_AND_PAYMENT', 'ramesh', 800, 500]);
  assert.deepEqual(fields('আজ রমেশের কাজ করেছি মজুরি 800 টাকা 500 পেয়েছি'), ['RECORD_WORK_AND_PAYMENT', 'ramesh', 800, 500]);
  assert.deepEqual(fields('সুরেশ ৫০০ টাকা দিয়েছে'), ['RECORD_PAYMENT', 'suresh', null, 500]);
  assert.deepEqual(fields('சுரேஷ் ஐநூறு ரூபாய் கொடுத்தார்'), ['RECORD_PAYMENT', 'suresh', null, 500]);
});

test('LANG-04 "how much money do I have" and spending in the new languages', () => {
  for (const text of ['என்னிடம் எவ்வளவு பணம் இருக்கிறது', 'నా దగ్గర ఎంత డబ్బు ఉంది', 'माझ्याकडे किती पैसे आहेत', 'আমার কাছে কত টাকা আছে']) {
    assert.equal(understand(text, options).intent, 'GET_CASH', text);
  }
  const spent = understand('நேற்று 200 ரூபாய் செலவு', options);
  assert.deepEqual([spent.intent, spent.spent_rupees, spent.date_ref], ['RECORD_EXPENSE', 200, '2026-11-25']);
});

test('LANG-05 yes and no on the confirm screen in the new languages', () => {
  for (const text of ['ஆம்', 'అవును', 'हो', 'হ্যাঁ']) assert.equal(readAnswer(text), 'yes', text);
  for (const text of ['இல்லை', 'వద్దు', 'नाही', 'না']) assert.equal(readAnswer(text), 'no', text);
});

test('LANG-06 the demo employers are named in the app language; other employers keep their names', async () => {
  const { localizeSampleEmployers } = await import('../packages/core/src/demoLedger.ts');
  const employers = [...sampleEmployers, { id: 'x', name: 'राजू', rate: 0, opening: 0 }];
  assert.deepEqual(localizeSampleEmployers(employers, 'en').map((employer) => employer.name), ['Suresh', 'Ramesh', 'राजू']);
  assert.deepEqual(localizeSampleEmployers(employers, 'kn').map((employer) => employer.name).slice(0, 2), ['ಸುರೇಶ್', 'ರಮೇಶ್']);
});

test('VOICE-01 voices for a language: Indian and offline first, with gender and offline shown', async () => {
  const { voicesFor, pickVoice } = await import('../packages/core/src/voices.ts');
  const phone = [
    { id: 'hi-in-x-hid-network', name: 'hi-in-x-hid-network', language: 'hi-IN' },
    { id: 'hi-in-x-hia-local', name: 'hi-in-x-hia-local', language: 'hi-IN' },
    { id: 'hi-in-x-hie-local', name: 'hi-in-x-hie-local', language: 'hi-IN' },
    { id: 'en-us-x-sfg-local', name: 'en-us-x-sfg-local', language: 'en-US' },
  ];
  assert.deepEqual(voicesFor(phone, 'hi').map((voice) => [voice.id, voice.gender, voice.offline]),
    [['hi-in-x-hia-local', 'female', true], ['hi-in-x-hie-local', 'male', true], ['hi-in-x-hid-network', 'male', false]]);
  assert.equal(pickVoice(phone, 'hi', 'male').id, 'hi-in-x-hie-local');
});

test('NAME-01 a name with s, a vowel and h matches across scripts (सोहन = Sohan, सहन = Sahan)', async () => {
  const { nameKey } = await import('../packages/core/src/voiceEntry.ts');
  assert.equal(nameKey('सोहन'), nameKey('Sohan'));
  assert.equal(nameKey('सहन'), nameKey('Sahan'));
  assert.equal(nameKey('सुरेश'), nameKey('Suresh'));
  assert.equal(nameKey('ಸೋಹನ್'), nameKey('Sohan'));
});
