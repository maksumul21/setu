/**
 * POST /api/pharmacy/verify  { code, last4 }
 * Code alone is never enough: the last 4 digits of the patient's phone must also match.
 * Returns { id } for the matching prescription (whatever its status — the dispense page shows
 * valid / already used / expired), or { id: null } when nothing matches.
 */
import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { findPrescriptionId } from '@/lib/db';
import { hit } from '@/lib/ratelimit';

export async function POST(req: Request) {
  const { session, error } = await requireApiRole('pharmacist', 'admin');
  if (error) return error;

  // 30 lookups per 10 minutes per staff account is plenty for a real counter.
  if (!hit(`verify:${session.uid}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'অনেকবার চেষ্টা করা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন' }, { status: 429 });
  }

  const b = (await req.json().catch(() => ({}))) as { code?: string; last4?: string };
  const code = String(b.code ?? '').replace(/\D/g, '');
  const last4 = String(b.last4 ?? '').replace(/\D/g, '');
  if (code.length !== 4 || last4.length !== 4) {
    return NextResponse.json({ error: '৪ অঙ্কের কোড ও ফোন নম্বরের শেষ ৪ অঙ্ক দিন' }, { status: 400 });
  }
  return NextResponse.json({ id: await findPrescriptionId(code, last4) });
}
