import { NextResponse } from 'next/server';
import { dbHealth } from '@/lib/db';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

/** GET /api/health — which modes are active and whether the DB is seeded. No personal data. */
export async function GET() {
  try {
    const db = await dbHealth();
    return NextResponse.json({ ok: true, db, ai: env.aiMode, sms: env.smsMode, demo: env.demoMode });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
