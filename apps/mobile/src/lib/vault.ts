// Encrypted storage on the phone. The diary copy kept for offline use, the upload queue and the login
// session are sealed with AES-256-GCM before they are written; the key lives only in the phone's secure
// storage (Android Keystore), never in plain storage and never off the phone.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { utf8Decode, utf8Encode } from '@core/utf8.ts';

const KEY_NAME = 'vault-key';
const PREFIX = 'v1:';
let keyPromise: Promise<Crypto.AESEncryptionKey> | null = null;

/** The phone's own key, made once and kept in secure storage. */
function vaultKey() {
  keyPromise ??= (async () => {
    const stored = await SecureStore.getItemAsync(KEY_NAME);
    if (stored) return Crypto.AESEncryptionKey.import(stored, 'base64');
    const key = await Crypto.AESEncryptionKey.generate(Crypto.AESKeySize.AES256);
    await SecureStore.setItemAsync(KEY_NAME, await key.encoded('base64'));
    return key;
  })().catch((cause) => {
    keyPromise = null;
    throw cause;
  });
  return keyPromise;
}

/** Text → sealed text ("v1:" + base64 of nonce, ciphertext and tag). */
export async function seal(plain: string) {
  const sealed = await Crypto.aesEncryptAsync(utf8Encode(plain), await vaultKey());
  return PREFIX + await sealed.combined('base64');
}

/** Sealed text → text. Older plain values (written before encryption) are read as they are. Null if it cannot be opened. */
export async function open(stored: string | null): Promise<string | null> {
  if (stored === null) return null;
  if (!stored.startsWith(PREFIX)) return stored;
  try {
    const sealed = Crypto.AESSealedData.fromCombined(stored.slice(PREFIX.length));
    const bytes = await Crypto.aesDecryptAsync(sealed, await vaultKey(), { output: 'bytes' });
    return utf8Decode(bytes);
  } catch {
    return null;
  }
}

/** AsyncStorage with every value sealed: same calls, encrypted at rest. Plain values are re-sealed on their next write. */
// The web preview has no secure key storage, so it keeps plain storage (the Android app is what workers use).
const web = Platform.OS === 'web';

export const sealedStorage = web ? AsyncStorage : {
  async getItem(key: string) {
    return open(await AsyncStorage.getItem(key));
  },
  async setItem(key: string, value: string) {
    await AsyncStorage.setItem(key, await seal(value));
  },
  async removeItem(key: string) {
    await AsyncStorage.removeItem(key);
  },
};
