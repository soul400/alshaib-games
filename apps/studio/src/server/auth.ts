import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';

export type AuthRole = 'host' | 'admin';
export interface AuthUser {
  username: string;
  displayName: string;
  avatar: string;
  role: AuthRole;
  tiktokChannel: string;
  defaultDonationUrl: string;
}

const COOKIE_NAME = 'aep_session';
const SESSION_TTL_SECONDS = 60 * 60 * 8;

const PROFILES: Record<string, Omit<AuthUser, 'username' | 'role'>> = {
  shayeb: { displayName: 'الشايب (Shayeb)', avatar: '/alshaib-streamer.jpg', tiktokChannel: 'soul80810', defaultDonationUrl: 'https://tip.live/shayeb' },
  ashley: { displayName: 'آشلي (Ashley)', avatar: '/hunter-character.png', tiktokChannel: 'userashllay', defaultDonationUrl: 'https://tip.live/ashley' },
  souls5209: { displayName: 'souls5209', avatar: '/alshaib-logo.png', tiktokChannel: 'souls5209', defaultDonationUrl: 'https://tip.live/souls5209' },
  admin: { displayName: 'الإدارة (Admin)', avatar: '/alshaib-logo.png', tiktokChannel: 'soul80810', defaultDonationUrl: 'https://tip.live/admin' },
};

interface SessionPayload { sub: string; role: AuthRole; exp: number; }

function getSecret(): string {
  const secret = process.env.AEP_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('AEP_AUTH_SECRET must be configured with at least 32 characters');
  return secret;
}

function sign(value: string): string {
  return createHmac('sha256', getSecret()).update(value).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function getCredentials(): Record<string, { password: string; role: AuthRole }> {
  const raw = process.env.AEP_AUTH_USERS;
  if (!raw) throw new Error('AEP_AUTH_USERS is not configured');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('AEP_AUTH_USERS must be a JSON object');
  return parsed;
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(username: string): { allowed: boolean; retryAfterSeconds: number } {
  const key = username.trim().toLowerCase();
  const now = Date.now();
  const current = loginAttempts.get(key);
  if (!current || current.resetAt <= now) {
    if (loginAttempts.size >= 10000) {
      for (const [entry, value] of loginAttempts) {
        if (value.resetAt <= now || loginAttempts.size >= 9000) loginAttempts.delete(entry);
        if (loginAttempts.size < 9000) break;
      }
    }
    loginAttempts.set(key, { count: 0, resetAt: now + LOGIN_WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (current.count >= LOGIN_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(username: string): void {
  const key = username.trim().toLowerCase();
  const now = Date.now();
  const current = loginAttempts.get(key);
  if (!current || current.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    current.count += 1;
  }
}

export function clearLoginFailures(username: string): void {
  loginAttempts.delete(username.trim().toLowerCase());
}

export function authenticateCredentials(username: string, password: string): AuthUser | null {
  const clean = username.trim().toLowerCase();
  const credentials = getCredentials();
  const account = credentials[clean];
  if (!account || typeof account.password !== 'string' || !['host', 'admin'].includes(account.role)) return null;
  if (!safeEqual(account.password, password)) return null;
  const profile = PROFILES[clean];
  if (!profile) return null;
  return { username: clean, role: account.role, ...profile };
}

export function createSessionToken(user: AuthUser): string {
  const payload: SessionPayload = {
    sub: user.username,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encoded}.${sign(encoded)}`;
}

export function readSession(request: NextRequest): AuthUser | null {
  try {
    const token = request.cookies.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, signature] = parts;
    if (!encoded || !signature || !safeEqual(sign(encoded), signature)) return null;
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (typeof payload.sub !== 'string' || !['host', 'admin'].includes(payload.role) || !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    const profile = PROFILES[payload.sub];
    if (!profile) return null;
    return { username: payload.sub, role: payload.role, ...profile };
  } catch {
    return null;
  }
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
}

export function hasTrustedRequestOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

export function isAuthorizedForChannel(user: AuthUser, username: string): boolean {
  const requested = username.trim().replace(/^@/, '').toLowerCase();
  return user.role === 'admin' || user.tiktokChannel.toLowerCase() === requested;
}
