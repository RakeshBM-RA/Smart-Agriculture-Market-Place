import crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function getEncryptionKey(): Buffer {
  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters for 2FA secret encryption');
  }
  return crypto.createHash('sha256').update(`totp:${secret}`).digest();
}

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function buildOtpAuthUri({
  secret,
  accountEmail,
  issuer = 'AgriSmart SuperAdmin',
}: {
  secret: string;
  accountEmail: string;
  issuer?: string;
}): string {
  const label = encodeURIComponent(`${issuer}:${accountEmail}`);
  const iss = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${iss}&algorithm=SHA1&digits=6&period=30`;
}

export function generateTotpTokenForStep(secret: string, step: number): string {
  const key = base32Decode(secret);
  const counter = Buffer.alloc(8);
  const hi = Math.floor(step / 0x100000000);
  const lo = step >>> 0;
  counter.writeUInt32BE(hi, 0);
  counter.writeUInt32BE(lo, 4);

  const hmac = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, code: string, windowSteps = 1): boolean {
  const clean = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean) || !secret) return false;

  const currentStep = Math.floor(Date.now() / 1000 / 30);
  const inputBuf = Buffer.from(clean, 'utf8');

  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const candidate = generateTotpTokenForStep(secret, currentStep + delta);
    const candBuf = Buffer.from(candidate, 'utf8');
    if (candBuf.length === inputBuf.length && crypto.timingSafeEqual(candBuf, inputBuf)) {
      return true;
    }
  }
  return false;
}

export function encryptTwoFactorSecret(plainSecret: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptTwoFactorSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  const parts = String(stored).split('.');
  if (parts.length !== 3) return null;
  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const enc = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function hashBackupCode(plainCode: string): string {
  const salt = process.env.SESSION_SECRET || 'agrismart_backup_salt';
  return crypto
    .createHmac('sha256', salt)
    .update(plainCode.trim().toUpperCase())
    .digest('hex');
}

export function generateBackupCodes(count = 8): { plain: string[]; hashed: string[] } {
  const plain: string[] = [];
  const hashed: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 5)}-${raw.slice(5)}`;
    plain.push(formatted);
    hashed.push(hashBackupCode(formatted));
  }
  return { plain, hashed };
}

export function consumeBackupCode(
  inputCode: string,
  hashedCodesRaw: unknown
): { matched: boolean; remainingHashes: string[] } {
  let list: string[] = [];
  if (Array.isArray(hashedCodesRaw)) {
    list = hashedCodesRaw.map(String);
  } else if (typeof hashedCodesRaw === 'string') {
    try {
      const parsed = JSON.parse(hashedCodesRaw);
      if (Array.isArray(parsed)) list = parsed.map(String);
    } catch {}
  }
  if (!inputCode || list.length === 0) {
    return { matched: false, remainingHashes: list };
  }

  const candidateHash = hashBackupCode(inputCode);
  const idx = list.findIndex((h) => {
    try {
      const a = Buffer.from(h, 'hex');
      const b = Buffer.from(candidateHash, 'hex');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  });

  if (idx === -1) {
    return { matched: false, remainingHashes: list };
  }
  const remainingHashes = list.filter((_, i) => i !== idx);
  return { matched: true, remainingHashes };
}
