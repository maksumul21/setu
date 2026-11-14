/**
 * Demo phone endpoints (DEMO_MODE only — they expose SMS for any number, which is fine for a demo
 * with seeded data but must never be enabled in production).
 *   GET  /api/sms/demo?phone=   → { phones, messages }
 *   POST /api/sms/demo          { phone, sms_id, text } → simulate the patient replying
 */
import { NextResponse } from 'next/server';
import { listRecentSms, listRecentSmsPhones, recordReply } from '@/lib/db';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

const off = () => NextResponse.json({ error: 'ডেমো মোড বন্ধ' }, { status: 404 });

export async function GET(req: Request) {
  if (!env.demoMode) return off();
  const phone = new URL(req.url).searchParams.get('phone');
  const phones = await listRecentSmsPhones();
  const selected = phone || phones[0]?.phone || null;
  const messages = selected ? await listRecentSms(selected, 50) : [];
  return NextResponse.json({ phones, phone: selected, messages });
}

export async function POST(req: Request) {
  if (!env.demoMode) return off();
  const b = (await req.json().catch(() => ({}))) as { phone?: string; sms_id?: string; text?: string };
  if (!b.phone || !b.text?.trim()) return NextResponse.json({ error: 'উত্তর লিখুন' }, { status: 400 });
  const result = await recordReply({ phone: b.phone, text: b.text, smsId: b.sms_id });
  if (!result.sms) return NextResponse.json({ error: 'উত্তর দেওয়ার মতো কোনো SMS নেই' }, { status: 404 });
  return NextResponse.json({ ok: true, flagged: result.sms.flagged, complaint: Boolean(result.complaint) });
}
