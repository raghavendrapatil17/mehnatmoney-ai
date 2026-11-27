import assert from 'node:assert/strict';
import { test } from 'vitest';
import { encodeWav, isSupportedWav, MAX_WAV_BYTES, SAMPLE_RATE } from '../supabase/functions/_shared/wav.ts';

test('a recording over 30 seconds is trimmed and accepted at the exact limit', () => {
  const wav = encodeWav([new Float32Array(SAMPLE_RATE * 31)]);
  assert.equal(wav.byteLength, MAX_WAV_BYTES);
  assert.equal(isSupportedWav(wav), true);
  assert.equal(isSupportedWav(new ArrayBuffer(MAX_WAV_BYTES + 2)), false);
});

test('short PCM is accepted; empty, truncated, or inconsistent headers are rejected', () => {
  const wav = encodeWav([new Float32Array([-.5, .5])]);
  assert.equal(isSupportedWav(wav), true);
  assert.equal(isSupportedWav(encodeWav([new Float32Array(0)])), false);
  assert.equal(isSupportedWav(wav.slice(0, -2)), false);
  new DataView(wav).setUint32(24, 8000, true);
  assert.equal(isSupportedWav(wav), false);
});
