import type { MarketplaceRole, UserProfile } from '@/lib/types/marketplace';
import { NextRequest, NextResponse } from 'next/server';

export const SESSION_COOKIE = 'sam_session';
export const OAUTH_STATE_COOKIE = 'sam_oauth_state';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
export const OAUTH_STATE_MAX_AGE = 10 * 60;

export interface SessionPayload {
  sub: string;
  role: MarketplaceRole;
  exp: number;
}

export interface VerifiedSessionIdentity {
  userId: string;
  modeRole: MarketplaceRole;
  expiresAt: number;
}

interface LegacySessionPayload {
  user?: { id?: string | number; role?: string };
  expiresAt?: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters');
  }
  return secret;
}

async function getEncryptionKey() {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(getSessionSecret()));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

function encodeBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

function decodeBase64Url(value: string): Uint8Array {
  return new Uint8Array(Buffer.from(value, 'base64url'));
}

export function getCookieOptions(maxAge: number) {
  const isHttps = (process.env.NEXT_PUBLIC_APP_URL || '').startsWith('https://');
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' && isHttps,
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

export async function encryptSession<T extends object>(payload: T): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await getEncryptionKey(),
    encoder.encode(JSON.stringify(payload)),
  );

  return `${encodeBase64Url(iv)}.${encodeBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptSession<T extends object>(value?: string): Promise<T | null> {
  if (!value) return null;

  const parts = value.split('.');
  if (parts.length !== 2) return null;

  try {
    const iv = decodeBase64Url(parts[0]);
    const ciphertext = decodeBase64Url(parts[1]);
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      await getEncryptionKey(),
      ciphertext as BufferSource,
    );
    return JSON.parse(decoder.decode(plaintext)) as T;
  } catch {
    return null;
  }
}

function normalizeSessionRole(raw: unknown): MarketplaceRole | null {
  const role = String(raw || '').toUpperCase();
  return role === 'BUYER' || role === 'FARMER' || role === 'ADMIN' ? role : null;
}

export async function createSessionToken(
  userId: string | number,
  modeRole: MarketplaceRole,
  maxAge = SESSION_MAX_AGE,
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + maxAge;
  return encryptSession<SessionPayload>({
    sub: String(userId),
    role: modeRole,
    exp,
  });
}

export async function parseSessionToken(value?: string): Promise<VerifiedSessionIdentity | null> {
  const payload = await decryptSession<SessionPayload & LegacySessionPayload>(value);
  if (!payload) return null;

  const nowSeconds = Math.floor(Date.now() / 1000);
  let expiresAt: number | null = null;
  let userId: string | null = null;
  let modeRole: MarketplaceRole | null = null;

  if (typeof payload.exp === 'number') {
    expiresAt = payload.exp;
    userId = payload.sub ? String(payload.sub) : null;
    modeRole = normalizeSessionRole(payload.role);
  } else if (payload.user?.id && payload.expiresAt) {
    const parsedExpiry = Date.parse(payload.expiresAt);
    expiresAt = Number.isFinite(parsedExpiry) ? Math.floor(parsedExpiry / 1000) : null;
    userId = String(payload.user.id);
    modeRole = normalizeSessionRole(payload.user.role);
  }

  if (!expiresAt || !userId || !modeRole || expiresAt <= nowSeconds) {
    return null;
  }

  return { userId, modeRole, expiresAt };
}

export async function attachSessionCookie(
  response: NextResponse,
  user: Pick<UserProfile, 'id' | 'role'>,
  rememberMe = true,
) {
  const maxAge = rememberMe ? SESSION_MAX_AGE : 60 * 60 * 12;
  const token = await createSessionToken(user.id, user.role, maxAge);
  response.cookies.set(SESSION_COOKIE, token, getCookieOptions(maxAge));
  return response;
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, '', getCookieOptions(0));
  return response;
}

export async function createSessionResponse(request: NextRequest, user: UserProfile) {
  const response = NextResponse.redirect(
    new URL('/login-success?oauth=true', request.nextUrl.origin),
    303,
  );
  await attachSessionCookie(response, user, true);
  return response;
}
