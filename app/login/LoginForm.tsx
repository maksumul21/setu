'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Icon } from '@/components/Icon';
import type { Role } from '@/lib/types';

/** Supabase wants E.164; staff type local numbers like 017XXXXXXXX. */
function toE164(phone: string) {
  const d = phone.replace(/\D/g, '');
  if (d.startsWith('880')) return `+${d}`;
  if (d.startsWith('0')) return `+88${d}`;
  return `+880${d}`;
}

const DEMO_BUTTONS: { role: Role; label: string; icon: Parameters<typeof Icon>[0]['name'] }[] = [
  { role: 'doctor', label: 'ডাক্তার হিসেবে ঢুকুন', icon: 'stethoscope' },
  { role: 'pharmacist', label: 'ফার্মাসিস্ট হিসেবে ঢুকুন', icon: 'pill' },
  { role: 'admin', label: 'অ্যাডমিন হিসেবে ঢুকুন', icon: 'chart' },
];

export default function LoginForm({
  demoMode,
  otpEnabled,
  next,
}: {
  demoMode: boolean;
  otpEnabled: boolean;
  next: string | null;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const go = (redirect: string) => {
    // Full navigation so the server layout re-renders with the new session.
    window.location.href = next ?? redirect;
  };

  async function demoLogin(role: Role) {
    setBusy(role);
    setError(null);
    try {
      const res = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'লগইন ব্যর্থ');
      // If `next` belongs to another role's area, middleware simply sends the user to their own home.
      go(data.redirect);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  const supabase = () =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false },
    });

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy('otp');
    setError(null);
    const { error } = await supabase().auth.signInWithOtp({ phone: toE164(phone) });
    setBusy(null);
    if (error) return setError('OTP পাঠানো যায়নি: ' + error.message);
    setOtpSent(true);
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy('otp');
    setError(null);
    const { data, error } = await supabase().auth.verifyOtp({ phone: toE164(phone), token: otp, type: 'sms' });
    if (error || !data.session) {
      setBusy(null);
      return setError('OTP সঠিক নয়');
    }
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ access_token: data.session.access_token }),
    });
    const body = await res.json();
    if (!res.ok) {
      setBusy(null);
      return setError(body.error ?? 'লগইন ব্যর্থ');
    }
    go(body.redirect);
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
          {error}
        </div>
      )}

      {demoMode && (
        <section className="card flex flex-col gap-3">
          <h2 className="text-lg font-semibold">ডেমো লগইন</h2>
          <p className="-mt-2 text-sm text-slate-500">এক ক্লিকে নমুনা ব্যবহারকারী হিসেবে ঢুকুন</p>
          {DEMO_BUTTONS.map((b) => (
            <button
              key={b.role}
              onClick={() => demoLogin(b.role)}
              disabled={busy !== null}
              className={b.role === 'doctor' ? 'btn-primary w-full justify-start' : 'btn-secondary w-full justify-start'}
            >
              <Icon name={b.icon} className="h-6 w-6" />
              {busy === b.role ? 'ঢুকছে…' : b.label}
            </button>
          ))}
        </section>
      )}

      <section className="card">
        <h2 className="text-lg font-semibold">মোবাইল নম্বর ও OTP দিয়ে</h2>
        {!otpEnabled ? (
          <p className="mt-2 text-sm text-slate-500">
            OTP লগইন চালু নেই। Supabase কী (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY) সেট করলে চালু হবে।
          </p>
        ) : !otpSent ? (
          <form onSubmit={sendOtp} className="mt-3 flex flex-col gap-3">
            <label className="label" htmlFor="phone">
              মোবাইল নম্বর
            </label>
            <input
              id="phone"
              className="input"
              inputMode="tel"
              autoComplete="tel"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <button className="btn-primary" disabled={busy !== null || phone.replace(/\D/g, '').length < 11}>
              {busy === 'otp' ? 'পাঠানো হচ্ছে…' : 'OTP পাঠান'}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} className="mt-3 flex flex-col gap-3">
            <label className="label" htmlFor="otp">
              {phone} নম্বরে পাঠানো ৬ অঙ্কের কোড
            </label>
            <input
              id="otp"
              className="input text-center text-2xl tracking-[0.5em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              required
            />
            <button className="btn-primary" disabled={busy !== null || otp.length < 6}>
              {busy === 'otp' ? 'যাচাই হচ্ছে…' : 'যাচাই করুন'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOtpSent(false)}>
              নম্বর বদলান
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
