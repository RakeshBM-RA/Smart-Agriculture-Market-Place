import crypto from 'crypto';

const PBKDF2_ITERATIONS = 100000;
const KEY_LEN = 32;
const DIGEST = 'sha256';

export function hashPasswordPbkdf2(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LEN, DIGEST).toString('hex');
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${salt}$${derived}`;
}

export function verifyPasswordPbkdf2(password: string, storedHash: string): boolean {
  if (!storedHash || !password) return false;
  if (!storedHash.startsWith('pbkdf2_sha256$')) return false;

  const parts = storedHash.split('$');
  if (parts.length !== 4) return false;

  const iterations = parseInt(parts[1], 10);
  const salt = parts[2];
  const expectedHex = parts[3];
  if (!iterations || !salt || !expectedHex) return false;

  const derived = crypto.pbkdf2Sync(password, salt, iterations, KEY_LEN, DIGEST);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;

  return crypto.timingSafeEqual(derived, expected);
}
