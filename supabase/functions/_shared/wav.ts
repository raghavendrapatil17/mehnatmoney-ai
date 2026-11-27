export const SAMPLE_RATE = 16_000;
export const MAX_SECONDS = 30;
const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
export const MAX_WAV_BYTES = HEADER_BYTES + SAMPLE_RATE * MAX_SECONDS * BYTES_PER_SAMPLE;

function wavHeader(dataBytes: number): DataView {
  const header = new DataView(new ArrayBuffer(HEADER_BYTES));
  header.setUint32(0, 0x52494646); // RIFF
  header.setUint32(4, dataBytes + 36, true);
  header.setUint32(8, 0x57415645); // WAVE
  header.setUint32(12, 0x666d7420); // fmt
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // Mono
  header.setUint32(24, SAMPLE_RATE, true);
  header.setUint32(28, SAMPLE_RATE * BYTES_PER_SAMPLE, true);
  header.setUint16(32, BYTES_PER_SAMPLE, true);
  header.setUint16(34, 16, true);
  header.setUint32(36, 0x64617461); // data
  header.setUint32(40, dataBytes, true);
  return header;
}

export function encodeWav(channels: Float32Array[]): ArrayBuffer {
  const frames = Math.min(channels[0].length, SAMPLE_RATE * MAX_SECONDS);
  const dataBytes = frames * BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(HEADER_BYTES + dataBytes);
  new Uint8Array(buffer).set(new Uint8Array(wavHeader(dataBytes).buffer));
  const wav = new DataView(buffer);
  for (let frame = 0; frame < frames; frame++) {
    let sum = 0;
    for (const channel of channels) sum += channel[frame];
    const sample = Math.max(-1, Math.min(1, sum / channels.length));
    wav.setInt16(HEADER_BYTES + frame * BYTES_PER_SAMPLE, Math.round(sample * 32767), true);
  }
  return buffer;
}

export function isSupportedWav(buffer: ArrayBuffer): boolean {
  const dataBytes = buffer.byteLength - HEADER_BYTES;
  if (dataBytes <= 0 || dataBytes % BYTES_PER_SAMPLE !== 0 || buffer.byteLength > MAX_WAV_BYTES) {
    return false;
  }
  const expected = new Uint8Array(wavHeader(dataBytes).buffer);
  const actual = new Uint8Array(buffer, 0, HEADER_BYTES);
  return expected.every((value, index) => value === actual[index]);
}
