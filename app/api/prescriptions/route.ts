/**
 * POST /api/prescriptions — the doctor's "নিশ্চিত করুন ও পাঠান".
 * Validates the reviewed rows, saves the prescription atomically (unique active 4-digit code),
 * then sends the prescription SMS. The prescription is saved even if SMS delivery fails;
 * the success page shows the SMS status.
 */
import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createPrescription, DbError, getMedicinesByIds, getPatient, type NewPrescriptionItem } from '@/lib/db';
import { rxMessage, sendSms } from '@/lib/sms';
import type { InputMode } from '@/lib/types';

const MAX_ITEMS = 20;

function bad(msg: string) {
  return NextResponse.json({ error: msg }, { status: 400 });
}

export async function POST(req: Request) {
  const { session, error } = await requireApiRole('doctor');
  if (error) return error;
  if (!session.facility_id) return bad('আপনার কোনো হাসপাতাল নির্ধারিত নেই');

  const b = (await req.json().catch(() => ({}))) as {
    patient_id?: string;
    input_mode?: InputMode;
    items?: Partial<NewPrescriptionItem>[];
  };

  const patient = b.patient_id ? await getPatient(b.patient_id) : null;
  if (!patient) return bad('রোগী পাওয়া যায়নি');
  const input_mode: InputMode = b.input_mode && ['voice', 'photo', 'manual'].includes(b.input_mode) ? b.input_mode : 'manual';

  const raw = Array.isArray(b.items) ? b.items : [];
  if (raw.length === 0) return bad('অন্তত একটি ওষুধ যোগ করুন');
  if (raw.length > MAX_ITEMS) return bad(`সর্বোচ্চ ${MAX_ITEMS}টি ওষুধ`);

  const meds = await getMedicinesByIds(raw.map((i) => String(i.medicine_id ?? '')));
  const items: NewPrescriptionItem[] = [];
  for (const [n, i] of raw.entries()) {
    const row = `সারি ${(n + 1).toLocaleString('bn-BD')}: `;
    const med = meds.get(String(i.medicine_id ?? ''));
    if (!med) return bad(row + 'তালিকা থেকে ওষুধ নির্বাচন করুন');
    const dose = Number(i.dose);
    const freq = Number(i.frequency_per_day);
    const days = Number(i.duration_days);
    const qty = Number(i.quantity);
    if (!(dose > 0 && dose <= 20)) return bad(row + 'ডোজ সঠিক নয়');
    if (!Number.isInteger(freq) || freq < 1 || freq > 8) return bad(row + 'দিনে কতবার — ১ থেকে ৮');
    if (!Number.isInteger(days) || days < 1 || days > 365) return bad(row + 'কতদিন — ১ থেকে ৩৬৫');
    if (!Number.isInteger(qty) || qty < 1 || qty > 2000) return bad(row + 'পরিমাণ সঠিক নয়');
    items.push({
      medicine_id: med.id,
      dose,
      frequency_per_day: freq,
      duration_days: days,
      quantity: qty,
      instructions: String(i.instructions ?? '').trim().slice(0, 200) || null,
    });
  }

  let rx;
  try {
    rx = await createPrescription({
      patient_id: patient.id,
      doctor_id: session.uid,
      facility_id: session.facility_id,
      input_mode,
      items,
    });
  } catch (e) {
    if (e instanceof DbError) return NextResponse.json({ error: 'সংরক্ষণ ব্যর্থ: ' + e.code }, { status: 409 });
    throw e;
  }

  const sms = await sendSms({
    patient_phone: patient.phone,
    type: 'rx',
    body: rxMessage(rx.code, items.map((i) => meds.get(i.medicine_id)!)),
    related_prescription_id: rx.id,
  });

  return NextResponse.json({ id: rx.id, code: rx.code, sms_delivered: sms.delivered }, { status: 201 });
}
