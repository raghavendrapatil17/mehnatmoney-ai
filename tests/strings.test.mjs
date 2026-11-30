import assert from 'node:assert/strict';
import { test } from 'vitest';
import { resources } from '../packages/core/src/i18n.ts';
import { readAnswer } from '../packages/core/src/yesNo.ts';

test('I18N-01 every screen and reply has text in all seven languages, with the same placeholders (rule 9)', () => {
  const en = resources.en.translation;
  for (const language of ['hi', 'kn', 'ta', 'te', 'mr', 'bn']) {
    const other = resources[language].translation;
    assert.deepEqual(Object.keys(other).sort(), Object.keys(en).sort(), language + ' keys');
    for (const [key, value] of Object.entries(en)) {
      const holes = (text) => [...String(text).matchAll(/{{(\w+)}}/g)].map((match) => match[1]).sort();
      assert.deepEqual(holes(other[key]), holes(value), `${language}.${key} placeholders`);
      assert.ok(String(other[key]).trim(), `${language}.${key} is empty`);
    }
  }
});

test('VOICE-YES-KN Kannada answers on the confirm screen', () => {
  for (const text of ['ಹೌದು', 'ಹೌದು ಸರಿ', 'ಆಯ್ತು']) assert.equal(readAnswer(text), 'yes', text);
  for (const text of ['ಇಲ್ಲ', 'ಬೇಡ', 'ರದ್ದುಮಾಡಿ']) assert.equal(readAnswer(text), 'no', text);
  for (const text of ['ಬದಲಿಸಿ', 'ತಿದ್ದಿ']) assert.equal(readAnswer(text), 'edit', text);
  for (const text of ['ಹೌದು ಇಲ್ಲ', 'ಸುರೇಶ್']) assert.equal(readAnswer(text), null, text);
});

test('DATE-KN Kannada dates and money read naturally', async () => {
  const { formatMoney, formatMonth } = await import('../packages/core/src/format.ts');
  const { setupI18n, i18next } = await import('../packages/core/src/i18n.ts');
  const { formatDay } = await import('../packages/core/src/dates.ts');
  await setupI18n('kn');
  try {
    assert.match(formatMoney(30_000, 'kn'), /₹\s?300/);
    assert.match(formatMonth('2026-11', 'kn'), /ನವೆಂಬರ್/);
    assert.equal(formatDay('2026-11-27', 'kn', '2026-11-27'), 'ಇಂದು');
    assert.equal(i18next.t('replyPending', { employer: 'ರಮೇಶ್', amount: '₹300' }), 'ರಮೇಶ್ ಅವರಿಂದ ನಿಮಗೆ ₹300 ಬಾಕಿ ಇದೆ.');
  } finally {
    await i18next.changeLanguage('en');
  }
});
