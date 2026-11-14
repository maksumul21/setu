/**
 * POST /api/pharmacy/dispense  { prescription_id, items: [{ medicine_id, quantity_given }] }
 * Dispenses atomically (single-use, stock decrement, ledger) then sends the receipt SMS
 * listing exactly what was handed over, so the patient can reply "0" if they got nothing.
 */
import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { DbError, dispensePrescription, getMedicinesByIds, getPrescriptionDetail } from '@/lib/db';
import { receiptMessage, sendSms } from '@/lib/sms';

const ERRORS: Record<string, [number, string]> = {
  NOT_FOUND: [404, 'প্রেসক্রিপশন পাওয়া যায়নি'],
  ALREADY_USED: [409, 'এই কোড আগেই ব্যবহৃত হয়েছে'],
  EXPIRED: [409, 'প্রেসক্রিপশনের মেয়াদ শেষ'],
  NOT_ON_PRESCRIPTION: [400, 'এই ওষুধ প্রেসক্রিপশনে নেই'],
  INSUFFICIENT_STOCK: [409, 'স্টকে যথেষ্ট ওষুধ নেই'],
  BAD_QUANTITY: [400, 'পরিমাণ সঠিক নয়'],
};

export async function POST(req: Request) {
  const { session, error } = await requireApiRole('pharmacist');
  if (error) return error;
  if (!session.facility_id) return NextResponse.json({ error: 'আপনার কোনো ফার্মেসি নির্ধারিত নেই' }, { status: 400 });

  const b = (await req.json().catch(() => ({}))) as {
    prescription_id?: string;
    items?: { medicine_id?: string; quantity_given?: number }[];
  };
  const rx = b.prescription_id ? await getPrescriptionDetail(b.prescription_id) : null;
  if (!rx) return NextResponse.json({ error: ERRORS.NOT_FOUND[1] }, { status: 404 });

  const items = (Array.isArray(b.items) ? b.items : []).map((i) => ({
    medicine_id: String(i.medicine_id ?? ''),
    quantity_given: Number(i.quantity_given),
  }));
  if (items.some((i) => !Number.isInteger(i.quantity_given) || i.quantity_given < 0 || i.quantity_given > 5000)) {
    return NextResponse.json({ error: ERRORS.BAD_QUANTITY[1] }, { status: 400 });
  }
  // Never give more than prescribed.
  for (const i of items) {
    const line = rx.items.find((x) => x.medicine_id === i.medicine_id);
    if (line && i.quantity_given > line.quantity) {
      return NextResponse.json({ error: `${line.medicine.brand_name ?? line.medicine.generic_name}: প্রেসক্রিপশনের চেয়ে বেশি দেওয়া যাবে না` }, { status: 400 });
    }
  }
  if (!items.some((i) => i.quantity_given > 0)) {
    return NextResponse.json({ error: 'অন্তত একটি ওষুধ নির্বাচন করুন' }, { status: 400 });
  }

  let dispenses;
  try {
    dispenses = await dispensePrescription({
      prescription_id: rx.id,
      pharmacist_id: session.uid,
      facility_id: session.facility_id,
      items,
    });
  } catch (e) {
    if (e instanceof DbError && ERRORS[e.code]) {
      const [status, msg] = ERRORS[e.code];
      return NextResponse.json({ error: msg, code: e.code }, { status });
    }
    throw e;
  }

  const meds = await getMedicinesByIds(dispenses.map((d) => d.medicine_id));
  const sms = await sendSms({
    patient_phone: rx.patient.phone,
    type: 'receipt',
    body: receiptMessage(dispenses.map((d) => ({ medicine: meds.get(d.medicine_id)!, quantity: d.quantity_given }))),
    related_dispense_id: dispenses[0]?.id ?? null,
    related_prescription_id: rx.id,
  });

  return NextResponse.json({ ok: true, dispensed: dispenses.length, sms_delivered: sms.delivered });
}
