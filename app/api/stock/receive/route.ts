/** POST /api/stock/receive  { medicine_id, quantity } — "স্টক এসেছে" at the pharmacist's own facility. */
import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { DbError, receiveStock } from '@/lib/db';

export async function POST(req: Request) {
  const { session, error } = await requireApiRole('pharmacist');
  if (error) return error;
  if (!session.facility_id) return NextResponse.json({ error: 'আপনার কোনো ফার্মেসি নির্ধারিত নেই' }, { status: 400 });

  const b = (await req.json().catch(() => ({}))) as { medicine_id?: string; quantity?: number };
  const quantity = Number(b.quantity);
  if (!b.medicine_id || !Number.isInteger(quantity) || quantity <= 0 || quantity > 100_000) {
    return NextResponse.json({ error: 'ওষুধ ও সঠিক পরিমাণ দিন' }, { status: 400 });
  }
  try {
    const stock = await receiveStock(session.facility_id, b.medicine_id, quantity, session.uid);
    return NextResponse.json({ stock });
  } catch (e) {
    if (e instanceof DbError) return NextResponse.json({ error: 'সংরক্ষণ ব্যর্থ: ' + e.code }, { status: 400 });
    throw e;
  }
}
