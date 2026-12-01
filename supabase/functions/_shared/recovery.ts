// Account recovery code (item 7): one random 16-character code, shown once, lets a worker sign back in to the same
// diary on a new phone. It is the account's password; the sign-in name is derived from the code, so the worker only
// keeps the code. No SMS or email is sent. Kept free of Deno globals so the apps and Node tests share it.

/** 32 letters and digits that are hard to confuse when written by hand (no 0/O, 1/I). */
export const RECOVERY_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const RECOVERY_LENGTH = 16; // 80 bits

/** A new code from random bytes (one byte per character; 256 is a multiple of 32, so no bias). */
export function makeRecoveryCode(random: Uint8Array) {
  if (random.length < RECOVERY_LENGTH) throw new Error('not enough random bytes');
  return Array.from(random.subarray(0, RECOVERY_LENGTH), (byte) => RECOVERY_ALPHABET[byte % 32]).join('');
}

/** What the worker typed → the code, or null. Spaces, dashes and case do not matter; O is read as 0 → refused. */
export function readRecoveryCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  if (code.length !== RECOVERY_LENGTH) return null;
  return [...code].every((char) => RECOVERY_ALPHABET.includes(char)) ? code : null;
}

/** "ABCD-EFGH-JKLM-NPQR", for showing and writing down. */
export const showRecoveryCode = (code: string) => code.match(/.{1,4}/g)!.join('-');

/** The text hashed to make the sign-in name. */
export const recoveryNameInput = (code: string) => 'mehnatmoney-recovery:' + code;

/** The account's sign-in name, from the SHA-256 (hex) of recoveryNameInput(code). Never used to send email. */
export const recoveryEmail = (sha256Hex: string) => `r${sha256Hex.slice(0, 32)}@recovery.mehnatmoney.app`;

export const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
