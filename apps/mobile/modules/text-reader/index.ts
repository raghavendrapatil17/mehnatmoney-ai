// The on-device text reader (ML Kit), from the local Android module. Not available on the web preview.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

type TextReader = { readLines(uri: string, script: 'latin' | 'devanagari'): Promise<string[]> };

const native = Platform.OS === 'android' ? requireOptionalNativeModule<TextReader>('TextReader') : null;

export const canReadText = Boolean(native);

/** The text lines in a photo, top to bottom. Hindi and Marathi registers use the Devanagari reader. */
export async function readLines(uri: string, script: 'latin' | 'devanagari') {
  if (!native) throw new Error('Text reading needs the Android app');
  return native.readLines(uri, script);
}
