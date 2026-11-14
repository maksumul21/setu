/**
 * POST /api/sms/inbound — webhook for the live SMS gateway's incoming messages.
 * Auth: shared secret in `x-setu-secret` header or `?secret=` (gateways differ) = SMS_INBOUND_SECRET.
 * Accepts JSON or form-encoded bodies with common field names:
 *   from | msisdn | sender | mobile     and     text | message | body | sms
 * A reply of "0" flags the latest receipt sent to that phone and opens a complaint.
 */
import { NextResponse } from 'next/server';
import { normalizePhone, recordReply } from '@/lib/db';

export async function POST(req: Request) {
  const secret = process.env.SMS_INBOUND_SECRET;
  const url = new URL(req.url);
  const given = req.headers.get('x-setu-secret') ?? url.searchParams.get('secret');
  if (!secret || given !== secret) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let body: Record<string, unknown> = {};
  const type = req.headers.get('content-type') ?? '';
  if (type.includes('application/json')) body = await req.json().catch(() => ({}));
  else body = Object.fromEntries((await req.formData().catch(() => new FormData())).entries());

  const pick = (...keys: string[]) => keys.map((k) => body[k]).find((v) => typeof v === 'string' && v.trim()) as string | undefined;
  const from = pick('from', 'msisdn', 'sender', 'mobile');
  const text = pick('text', 'message', 'body', 'sms');
  if (!from || !text) return NextResponse.json({ error: 'from and text required' }, { status: 400 });

  const result = await recordReply({ phone: normalizePhone(from), text });
  return NextResponse.json({ ok: true, matched: Boolean(result.sms), complaint: Boolean(result.complaint) });
}
