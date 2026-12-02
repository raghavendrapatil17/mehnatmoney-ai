// App lock: a 4-digit PIN (stored only as a salted SHA-256 hash in the phone's secure storage)
// and, if the phone has one, the fingerprint. Nothing about the lock leaves the phone.
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

/** Set once the first-run security step (PIN and reminders) has been shown. */
export const SECURITY_DONE = 'security-step-done';

const PIN = 'lock-pin';
const BIOMETRIC = 'lock-biometric';

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
const hash = (salt: string, pin: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + ':' + pin);

/** New PINs have 6 digits; PINs set before (4 digits) keep working until changed. */
export const PIN_LENGTH = 6;
export const isPin = (pin: string) => /^\d{4}$|^\d{6}$/.test(pin);
const LENGTH = 'lock-length';

/** How many digits the saved PIN has (4 for PINs set before 6-digit PINs). */
export async function pinLength() {
  const stored = await SecureStore.getItemAsync(LENGTH).catch(() => null);
  return stored ? Number(stored) : 4;
}

export async function lockEnabled() {
  return Boolean(await SecureStore.getItemAsync(PIN).catch(() => null));
}

export async function setPin(pin: string) {
  if (!/^\d{6}$/.test(pin)) throw new Error('PIN must be 6 digits');
  const salt = hex(Crypto.getRandomBytes(16));
  await SecureStore.setItemAsync(PIN, salt + '$' + await hash(salt, pin));
  await SecureStore.setItemAsync(LENGTH, String(pin.length));
}

export async function checkPin(pin: string) {
  const stored = await SecureStore.getItemAsync(PIN);
  if (!stored || !isPin(pin)) return false;
  const [salt, digest] = stored.split('$');
  return await hash(salt, pin) === digest;
}

export async function removeLock() {
  await SecureStore.deleteItemAsync(PIN);
  await SecureStore.deleteItemAsync(BIOMETRIC);
  await SecureStore.deleteItemAsync(LENGTH).catch(() => undefined);
}

export async function fingerprintAvailable() {
  // Many budget phones report their fingerprint as a "weak" (class 2) biometric; that is enough to unlock this app,
  // which also has its own PIN.
  const level = await LocalAuthentication.getEnrolledLevelAsync().catch(() => LocalAuthentication.SecurityLevel.NONE);
  if (level >= LocalAuthentication.SecurityLevel.BIOMETRIC_WEAK) return true;
  return await LocalAuthentication.hasHardwareAsync().catch(() => false) && await LocalAuthentication.isEnrolledAsync().catch(() => false);
}

export async function fingerprintOn() {
  return await SecureStore.getItemAsync(BIOMETRIC).catch(() => null) === '1' && await fingerprintAvailable();
}

export async function setFingerprint(on: boolean) {
  if (on) await SecureStore.setItemAsync(BIOMETRIC, '1');
  else await SecureStore.deleteItemAsync(BIOMETRIC);
}

export type FingerprintResult = 'ok' | 'cancelled' | 'lockout' | 'unavailable' | 'failed';

/**
 * Fingerprint only (no phone PIN fallback), for unlocking. Android sometimes cancels a prompt that opens while the app
 * is still coming to the front ("app_cancel"/"system_cancel"); that case is tried once more after a short wait.
 */
export async function unlockWithFingerprint(prompt: string, cancelLabel: string): Promise<FingerprintResult> {
  const once = () => LocalAuthentication.authenticateAsync({
    promptMessage: prompt, disableDeviceFallback: true, cancelLabel, biometricsSecurityLevel: 'weak',
  }).catch(() => ({ success: false as const, error: 'unknown' as const }));
  let result = await once();
  if (!result.success && (result.error === 'app_cancel' || result.error === 'system_cancel' || result.error === 'unknown')) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    result = await once();
  }
  if (result.success) return 'ok';
  if (result.error === 'lockout') return 'lockout';
  if (result.error === 'not_enrolled' || result.error === 'not_available' || result.error === 'passcode_not_set') return 'unavailable';
  if (result.error === 'user_cancel' || result.error === 'app_cancel' || result.error === 'system_cancel' || result.error === 'user_fallback') return 'cancelled';
  return 'failed';
}

/** The phone's own screen lock (PIN, pattern or fingerprint), for "Forgot PIN?". */
export async function unlockWithPhone(prompt: string) {
  const result = await LocalAuthentication.authenticateAsync({ promptMessage: prompt }).catch(() => ({ success: false }));
  return result.success;
}

// Wrong PINs: after every 5 in a row the app waits, twice as long each time (30 s, 1 min, 2 min … up to 30 min).
// The count and the wait are kept in secure storage, so closing the app does not reset them.
const STRIKES = 'lock-strikes';
const UNTIL = 'lock-until';

/** Seconds left before another PIN may be tried; 0 when trying is allowed. */
export async function lockoutSeconds() {
  const until = Number(await SecureStore.getItemAsync(UNTIL).catch(() => null) ?? 0);
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

/** Records a wrong PIN; returns the wait in seconds (0 if the worker can try again now). */
export async function recordWrongPin() {
  const strikes = Number(await SecureStore.getItemAsync(STRIKES).catch(() => null) ?? 0) + 1;
  await SecureStore.setItemAsync(STRIKES, String(strikes));
  if (strikes % 5 !== 0) return 0;
  const wait = Math.min(30 * 2 ** (strikes / 5 - 1), 1800);
  await SecureStore.setItemAsync(UNTIL, String(Date.now() + wait * 1000));
  return wait;
}

export async function clearWrongPins() {
  await SecureStore.deleteItemAsync(STRIKES).catch(() => undefined);
  await SecureStore.deleteItemAsync(UNTIL).catch(() => undefined);
}
