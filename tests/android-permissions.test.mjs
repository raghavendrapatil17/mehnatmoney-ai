import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const app = JSON.parse(readFileSync(new URL('../apps/mobile/app.json', import.meta.url), 'utf8')).expo;

test('PERM-01 the Android app keeps the microphone permission that voice entry needs', () => {
  assert.ok(app.android.permissions.includes('android.permission.RECORD_AUDIO'));
  // A plugin option of microphonePermission: false removes RECORD_AUDIO from the whole app (the 1.1.0 APK bug).
  for (const plugin of app.plugins) {
    const options = Array.isArray(plugin) ? plugin[1] ?? {} : {};
    assert.notEqual(options.microphonePermission, false, `${Array.isArray(plugin) ? plugin[0] : plugin} must not remove the microphone`);
  }
});
