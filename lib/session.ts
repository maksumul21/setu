/**
 * Minimal signed-cookie session, usable from both Edge middleware and Node route handlers
 * (only Web Crypto is used). The cookie carries user id, role and facility; it is HMAC-SHA256
 * signed with SESSION_SECRET so it cannot be forged client-side.
 *
 * Live mode: Supabase phone-OTP proves the phone number, then /api/auth/session issues this cookie.
 * Demo mode: /api/auth/demo issues it directly for the seeded demo users.
 */
import type { Role } from './types';

export const SESSION_COOKIE = 'setu_session';
export const SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours

export interface SessionData {
  uid: string;
  role: Role;
  name: string;
  facility_id: string | null;
  exp: number; // unix seconds
}

const DEV_FALLBACK_SECRET = 'setu-dev-only-secret-change-me';

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_MODE === 'false') {
    throw new Error('SESSION_SECRET (16+ chars) must be set in production');
  }
  return DEV_FALLBACK_SECRET;
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmac(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return b64url(new Uint8Array(sig));
}

export async function signSession(data: Omit<SessionData, 'exp'>): Promise<string> {
  const full: SessionData = { ...data, exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE };
  const payload = b64url(enc.encode(JSON.stringify(full)));
  return `${payload}.${await hmac(payload)}`;
}

export async function verifySession(token: string | undefined | null): Promise<SessionData | null> {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = await hmac(payload);
  // Constant-time-ish compare (lengths are fixed for valid tokens).
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as SessionData;
    if (data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

/** Which roles may open which route prefix. Admin can view everything. */
export const ROUTE_ROLES: { prefix: string; roles: Role[] }[] = [
  { prefix: '/doctor', roles: ['doctor', 'admin'] },
  { prefix: '/pharmacy', roles: ['pharmacist', 'admin'] },
  { prefix: '/admin', roles: ['admin'] },
];

export function rolesFor(pathname: string): Role[] | null {
  const hit = ROUTE_ROLES.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + '/'));
  return hit ? hit.roles : null;
}
