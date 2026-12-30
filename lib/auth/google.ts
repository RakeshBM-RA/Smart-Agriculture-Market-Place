import type { MarketplaceRole, UserProfile } from '@/lib/types/marketplace';
import { getDbPool } from '@/lib/db/mysql';
import {
  createSessionResponse,
  decryptSession,
  encryptSession,
  getCookieOptions,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_MAX_AGE,
} from '@/lib/auth/session';
import { NextRequest, NextResponse } from 'next/server';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

interface OAuthState {
  state: string;
  codeVerifier: string;
  expiresAt: string;
}

interface GoogleUserInfo {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
  email_verified?: boolean;
}

const OAUTH_PASSWORD_MARKER_PREFIX = 'oauth-';

function isMarketplaceRole(role: string): role is MarketplaceRole {
  return role === 'BUYER' || role === 'FARMER' || role === 'ADMIN';
}

function toUserProfile(user: {
  id: string;
  email: string;
  name: string;
  role: string;
  avatarUrl: string | null;
  phoneNumber: string | null;
  createdAt: string;
}): UserProfile {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phoneNumber ?? '',
    role: isMarketplaceRole(user.role) ? user.role : 'BUYER',
    avatarUrl: user.avatarUrl ?? undefined,
    state: 'Karnataka',
    district: 'Not provided',
    villageOrCity: 'Not provided',
    pincode: '000000',
    isVerified: true,
    createdAt: user.createdAt,
  };
}

function encodeBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

function getGoogleConfig(request: NextRequest): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const sessionSecret = process.env.SESSION_SECRET;
  if (!clientId || !clientSecret || !sessionSecret || sessionSecret.length < 32) return null;

  const origin = (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '');
  return {
    clientId,
    clientSecret,
    redirectUri: `${origin}/api/auth/google/callback`,
  };
}

function errorRedirect(request: NextRequest, error: string) {
  const url = new URL('/login', request.nextUrl.origin);
  url.searchParams.set('oauthError', error);
  return NextResponse.redirect(url, 303);
}

export async function startGoogleOAuth(request: NextRequest) {
  const config = getGoogleConfig(request);
  if (!config) return errorRedirect(request, 'configuration');

  const state = crypto.randomUUID();
  const codeVerifier = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const codeChallengeBuffer = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(codeVerifier),
  );
  const codeChallenge = encodeBase64Url(new Uint8Array(codeChallengeBuffer));
  const expiresAt = new Date(Date.now() + OAUTH_STATE_MAX_AGE * 1000).toISOString();

  const authorizationUrl = new URL(GOOGLE_AUTH_URL);
  authorizationUrl.searchParams.set('client_id', config.clientId);
  authorizationUrl.searchParams.set('redirect_uri', config.redirectUri);
  authorizationUrl.searchParams.set('response_type', 'code');
  authorizationUrl.searchParams.set('scope', 'openid email profile');
  authorizationUrl.searchParams.set('prompt', 'select_account');
  authorizationUrl.searchParams.set('state', state);
  authorizationUrl.searchParams.set('code_challenge', codeChallenge);
  authorizationUrl.searchParams.set('code_challenge_method', 'S256');

  const response = NextResponse.redirect(authorizationUrl, 307);
  response.cookies.set(
    OAUTH_STATE_COOKIE,
    await encryptSession<OAuthState>({ state, codeVerifier, expiresAt }),
    getCookieOptions(OAUTH_STATE_MAX_AGE),
  );
  return response;
}

export async function completeGoogleOAuth(request: NextRequest) {
  const config = getGoogleConfig(request);
  if (!config) return errorRedirect(request, 'configuration');

  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');
  if (!code || !state) return errorRedirect(request, 'invalid');

  const storedState = await decryptSession<OAuthState>(
    request.cookies.get(OAUTH_STATE_COOKIE)?.value,
  );
  if (
    !storedState ||
    storedState.state !== state ||
    Date.parse(storedState.expiresAt) <= Date.now()
  ) {
    return errorRedirect(request, 'invalid');
  }

  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: config.redirectUri,
      code_verifier: storedState.codeVerifier,
    }),
  });

  if (!tokenResponse.ok) return errorRedirect(request, 'provider');

  const tokenData = (await tokenResponse.json()) as { access_token?: string };
  if (!tokenData.access_token) return errorRedirect(request, 'provider');

  const userInfoResponse = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userInfoResponse.ok) return errorRedirect(request, 'provider');

  const userInfo = (await userInfoResponse.json()) as GoogleUserInfo;
  if (!userInfo.sub || !userInfo.email || userInfo.email_verified !== true) {
    return errorRedirect(request, 'provider');
  }

  const email = userInfo.email.trim().toLowerCase();
  const name = userInfo.name?.trim() || email.split('@')[0] || 'Google User';
  const avatarUrl = userInfo.picture?.trim() || null;

   try {
     const pool = getDbPool();
     const [existing]: any = await pool.query('SELECT id, email, name, role, phone, created_at FROM users WHERE email = ? LIMIT 1', [email]);
     let databaseUser: any;
     if (existing && existing.length > 0) {
       databaseUser = existing[0];
       await pool.query('UPDATE users SET name = ? WHERE id = ?', [name, databaseUser.id]);
     } else {
       const [res]: any = await pool.query(
         'INSERT INTO users (email, name, password, role, phone, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
         [email, name, `oauth-${crypto.randomUUID()}`, 'buyer', null],
       );
       const [rows]: any = await pool.query('SELECT id, email, name, role, phone, created_at FROM users WHERE id = ? LIMIT 1', [res.insertId]);
       databaseUser = rows[0];
     }
     const user = toUserProfile({
       id: String(databaseUser.id),
       email: databaseUser.email,
       name: databaseUser.name,
       role: String(databaseUser.role || 'BUYER').toUpperCase(),
       avatarUrl: avatarUrl,
       phoneNumber: databaseUser.phone,
       createdAt: databaseUser.created_at ? new Date(databaseUser.created_at).toISOString() : new Date().toISOString(),
     });
 
     const response = await createSessionResponse(request, user);
     response.cookies.delete(OAUTH_STATE_COOKIE);
     return response;
   } catch {
     return errorRedirect(request, 'database');
   }
}
