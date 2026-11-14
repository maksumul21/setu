/**
 * GET  /api/patients?q=   search by Health ID / phone / name (doctor, admin)
 * POST /api/patients      create a patient (doctor)
 */
import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createPatient, DbError, searchPatients } from '@/lib/db';
import type { Sex } from '@/lib/types';

export async function GET(req: Request) {
  const { error } = await requireApiRole('doctor', 'admin');
  if (error) return error;
  const q = new URL(req.url).searchParams.get('q') ?? '';
  return NextResponse.json({ patients: await searchPatients(q) });
}

const PHONE_RE = /^01[3-9]\d{8}$/;

export async function POST(req: Request) {
  const { error } = await requireApiRole('doctor');
  if (error) return error;

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(b.name ?? '').trim();
  const phone = String(b.phone ?? '').replace(/\D/g, '').replace(/^880/, '0');
  const age = b.age === '' || b.age == null ? null : Number(b.age);
  const sex = (['male', 'female', 'other'].includes(String(b.sex)) ? b.sex : null) as Sex | null;
  const health_id = String(b.health_id ?? '').trim() || null;

  if (name.length < 2) return NextResponse.json({ error: 'রোগীর নাম লিখুন' }, { status: 400 });
  if (!PHONE_RE.test(phone)) return NextResponse.json({ error: 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)' }, { status: 400 });
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 130))
    return NextResponse.json({ error: 'বয়স ০–১৩০ এর মধ্যে দিন' }, { status: 400 });
  if (health_id && !/^[A-Za-z0-9-]{4,20}$/.test(health_id))
    return NextResponse.json({ error: 'Health ID সঠিক নয়' }, { status: 400 });

  try {
    const patient = await createPatient({ name, phone, age, sex, health_id });
    return NextResponse.json({ patient }, { status: 201 });
  } catch (e) {
    if (e instanceof DbError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
