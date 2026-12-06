import assert from 'node:assert/strict';
import { test } from 'vitest';
import { helplines } from '../packages/core/src/advice.ts';
import { resources } from '../packages/core/src/i18n.ts';

test('HELP-01 helplines are fixed national numbers, each with a label in every language', () => {
  assert.deepEqual(helplines.map((line) => [line.id, line.number]), [
    ['eshram', '14434'], ['legal', '15100'], ['women', '181'], ['child', '1098'], ['health', '14555'], ['emergency', '112'],
  ]);
  for (const language of ['en', 'hi', 'kn', 'ta', 'te', 'mr', 'bn']) {
    for (const line of helplines) assert.ok(resources[language].translation['help_' + line.id], `${language} help_${line.id}`);
  }
});
