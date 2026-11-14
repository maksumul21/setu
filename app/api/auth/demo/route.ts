/**
 * POST /api/auth/demo  { role }  → signs in as the seeded demo user for that role.
 * Only available when DEMO_MODE=true (the default for the hackathon build).
 */
import { NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/auth';
import { getDemoUser } from '@/lib/db';
import { env } from '@/lib/env';
import { ROLE_HOME, type Role } from '@/lib/types';

const ROLES: Role[] = ['doctor', 'pharmacist', 'admin'];

export async function POST(req: Request) {
  if (!env.demoMode) return NextResponse.json({ error: 'ডেমো লগইন বন্ধ আছে' }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { role?: Role };
  const role = body.role;
  if (!role || !ROLES.includes(role)) return NextResponse.json({ error: 'ভুল ভূমিকা' }, { status: 400 });

  const user = await getDemoUser(role);
  if (!user) return NextResponse.json({ error: 'ডেমো ব্যবহারকারী পাওয়া যায়নি — seed চালান' }, { status: 404 });

  return setSessionCookie(NextResponse.json({ ok: true, redirect: ROLE_HOME[role] }), user);
}
