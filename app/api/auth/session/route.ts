/**
 * POST /api/auth/session  { access_token }
 * Live login: the browser completes Supabase phone-OTP, then sends us the Supabase access token.
 * We verify it with Supabase, read the verified phone number, and map it to a row in `users`.
 * Only staff registered in `users` can sign in; the role comes from our table, never the client.
 */
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { setSessionCookie } from '@/lib/auth';
import { getUserByPhone } from '@/lib/db';
import { env } from '@/lib/env';
import { ROLE_HOME } from '@/lib/types';

export async function POST(req: Request) {
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    return NextResponse.json({ error: 'OTP লগইন কনফিগার করা হয়নি' }, { status: 503 });
  }
  const { access_token } = (await req.json().catch(() => ({}))) as { access_token?: string };
  if (!access_token) return NextResponse.json({ error: 'টোকেন নেই' }, { status: 400 });

  const sb = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(access_token);
  if (error || !data.user?.phone) return NextResponse.json({ error: 'OTP যাচাই ব্যর্থ' }, { status: 401 });

  const user = await getUserByPhone(data.user.phone);
  if (!user) return NextResponse.json({ error: 'এই নম্বরটি নিবন্ধিত কর্মী নয়' }, { status: 403 });

  return setSessionCookie(NextResponse.json({ ok: true, redirect: ROLE_HOME[user.role] }), user);
}
