/** GET /api/medicines?q=  — fuzzy medicine autocomplete (generic + brand + Bangla aliases). Staff only. */
import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { searchMedicines } from '@/lib/db';

export async function GET(req: Request) {
  const { error } = await requireApiRole('doctor', 'pharmacist', 'admin');
  if (error) return error;
  const q = new URL(req.url).searchParams.get('q') ?? '';
  return NextResponse.json({ medicines: q.trim().length < 2 ? [] : await searchMedicines(q, 8) });
}
