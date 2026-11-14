/**
 * Server-side session helpers for Server Components and Route Handlers.
 * Middleware protects pages; API routes must call requireApiRole() themselves.
 */
import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession, type SessionData } from './session';
import type { Role, User } from './types';

export async function getSession(): Promise<SessionData | null> {
  return verifySession(cookies().get(SESSION_COOKIE)?.value);
}

/** For pages: redirect to /login if not signed in with one of `roles`. */
export async function requireRole(...roles: Role[]): Promise<SessionData> {
  const s = await getSession();
  if (!s || !roles.includes(s.role)) redirect('/login');
  return s;
}

/** For API routes: returns the session, or a 401/403 JSON response to return directly. */
export async function requireApiRole(
  ...roles: Role[]
): Promise<{ session: SessionData; error?: never } | { session?: never; error: NextResponse }> {
  const s = await getSession();
  if (!s) return { error: NextResponse.json({ error: 'লগইন প্রয়োজন' }, { status: 401 }) };
  if (!roles.includes(s.role)) return { error: NextResponse.json({ error: 'অনুমতি নেই' }, { status: 403 }) };
  return { session: s };
}

/** Attach a fresh session cookie for `user` to a response. */
export async function setSessionCookie(res: NextResponse, user: User) {
  const token = await signSession({ uid: user.id, role: user.role, name: user.name, facility_id: user.facility_id });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
