/**
 * Pharmacy: verify a prescription (code + last 4 phone digits), dispense atomically, stock.
 */
import 'server-only';
import type { Dispense, Medicine, Stock } from '../types';
import { DbError, isLocal, localDb, must, nowIso, persist, rpcError, supabaseAdmin } from './core';
import { effectiveStatus } from './prescriptions';

/**
 * Find the prescription for a code + last 4 digits of the patient's phone.
 * Codes are only unique among ACTIVE prescriptions, so several old rows may share a code;
 * we return the matching active one if any, else the most recent match (so a re-used
 * code shows "আগেই ব্যবহৃত" / "মেয়াদ শেষ" instead of "not found").
 */
export async function findPrescriptionId(code: string, last4: string): Promise<string | null> {
  type Row = { id: string; status: string; expires_at: string; created_at: string; phone: string };
  let rows: Row[];
  if (isLocal()) {
    const db = localDb();
    rows = db.prescriptions
      .filter((p) => p.code === code)
      .map((p) => ({ ...p, phone: db.patients.find((x) => x.id === p.patient_id)?.phone ?? '' }));
  } else {
    const data = must(
      await supabaseAdmin()
        .from('prescriptions')
        .select('id, status, expires_at, created_at, patients!inner(phone)')
        .eq('code', code)
        .like('patients.phone', `%${last4}`)
        .order('created_at', { ascending: false })
        .limit(20),
    ) as unknown as (Omit<Row, 'phone'> & { patients: { phone: string } })[];
    rows = data.map((r) => ({ ...r, phone: r.patients.phone }));
  }
  const matches = rows
    .filter((r) => r.phone.endsWith(last4))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const active = matches.find((r) => effectiveStatus(r as never) === 'active');
  return (active ?? matches[0])?.id ?? null;
}

/** Stock quantities at a facility for the given medicines (missing rows = 0). */
export async function getStockFor(facilityId: string, medicineIds: string[]): Promise<Map<string, number>> {
  const out = new Map(medicineIds.map((id) => [id, 0]));
  if (isLocal()) {
    for (const s of localDb().stock) if (s.facility_id === facilityId && out.has(s.medicine_id)) out.set(s.medicine_id, s.quantity);
    return out;
  }
  if (medicineIds.length === 0) return out;
  const rows = must(
    await supabaseAdmin().from('stock').select('medicine_id, quantity').eq('facility_id', facilityId).in('medicine_id', medicineIds),
  ) as Pick<Stock, 'medicine_id' | 'quantity'>[];
  for (const r of rows) out.set(r.medicine_id, r.quantity);
  return out;
}

export async function getDispensesFor(prescriptionId: string): Promise<Dispense[]> {
  if (isLocal()) return localDb().dispenses.filter((d) => d.prescription_id === prescriptionId);
  return must(await supabaseAdmin().from('dispenses').select('*').eq('prescription_id', prescriptionId));
}

/**
 * Dispense in ONE transaction: re-check status (single use + expiry), check every item is on the
 * prescription and in stock, decrement stock, write dispenses + ledger, mark prescription dispensed.
 * Throws DbError with codes: NOT_FOUND, ALREADY_USED, EXPIRED, NOT_ON_PRESCRIPTION, INSUFFICIENT_STOCK, BAD_QUANTITY.
 */
export async function dispensePrescription(input: {
  prescription_id: string;
  pharmacist_id: string;
  facility_id: string;
  items: { medicine_id: string; quantity_given: number }[];
}): Promise<Dispense[]> {
  const items = input.items.filter((i) => i.quantity_given > 0);

  if (!isLocal()) {
    const { data, error } = await supabaseAdmin().rpc('dispense_prescription', {
      p_prescription_id: input.prescription_id,
      p_pharmacist_id: input.pharmacist_id,
      p_facility_id: input.facility_id,
      p_items: items,
    });
    if (error) throw rpcError(error);
    return (data ?? []) as Dispense[];
  }

  // Local driver: validate everything first, then mutate — no await in between, so it is atomic.
  const db = localDb();
  const rx = db.prescriptions.find((p) => p.id === input.prescription_id);
  if (!rx) throw new DbError('NOT_FOUND');
  if (rx.status === 'dispensed') throw new DbError('ALREADY_USED');
  if (effectiveStatus(rx) === 'expired') {
    rx.status = 'expired';
    persist();
    throw new DbError('EXPIRED');
  }
  const onRx = new Set(db.prescription_items.filter((i) => i.prescription_id === rx.id).map((i) => i.medicine_id));
  const stockRows = new Map<string, Stock>();
  for (const it of items) {
    if (!Number.isInteger(it.quantity_given) || it.quantity_given < 0) throw new DbError('BAD_QUANTITY');
    if (!onRx.has(it.medicine_id)) throw new DbError('NOT_ON_PRESCRIPTION');
    const s = db.stock.find((x) => x.facility_id === input.facility_id && x.medicine_id === it.medicine_id);
    if (!s || s.quantity < it.quantity_given) throw new DbError('INSUFFICIENT_STOCK', `INSUFFICIENT_STOCK:${it.medicine_id}`);
    stockRows.set(it.medicine_id, s);
  }

  const now = nowIso();
  const out: Dispense[] = [];
  for (const it of items) {
    const s = stockRows.get(it.medicine_id)!;
    s.quantity -= it.quantity_given;
    s.updated_at = now;
    const d: Dispense = {
      id: crypto.randomUUID(),
      prescription_id: rx.id,
      pharmacist_id: input.pharmacist_id,
      facility_id: input.facility_id,
      medicine_id: it.medicine_id,
      quantity_given: it.quantity_given,
      given_at: now,
    };
    db.dispenses.push(d);
    db.stock_movements.push({
      id: crypto.randomUUID(),
      facility_id: input.facility_id,
      medicine_id: it.medicine_id,
      delta: -it.quantity_given,
      reason: 'dispense',
      ref_id: d.id,
      created_by: input.pharmacist_id,
      created_at: now,
    });
    out.push(d);
  }
  rx.status = 'dispensed';
  rx.dispensed_at = now;
  persist();
  return out;
}

// ------------------------------------------------------------------ stock page

export type StockRow = Stock & { medicine: Medicine };

export async function listStock(facilityId: string): Promise<StockRow[]> {
  if (isLocal()) {
    const db = localDb();
    const meds = new Map(db.medicines.map((m) => [m.id, m]));
    return db.stock.filter((s) => s.facility_id === facilityId).map((s) => ({ ...s, medicine: meds.get(s.medicine_id)! }));
  }
  const rows = must(
    await supabaseAdmin().from('stock').select('*, medicines(*)').eq('facility_id', facilityId).limit(5000),
  ) as (Stock & { medicines: Medicine })[];
  return rows.map(({ medicines, ...s }) => ({ ...s, medicine: medicines }));
}

/** "স্টক এসেছে": add received quantity and record it in the ledger. */
export async function receiveStock(facilityId: string, medicineId: string, quantity: number, userId: string): Promise<Stock> {
  if (!Number.isInteger(quantity) || quantity <= 0) throw new DbError('BAD_QUANTITY');
  if (!isLocal()) {
    const { data, error } = await supabaseAdmin().rpc('receive_stock', {
      p_facility_id: facilityId,
      p_medicine_id: medicineId,
      p_quantity: quantity,
      p_user_id: userId,
    });
    if (error) throw rpcError(error);
    return data as Stock;
  }
  const db = localDb();
  if (!db.medicines.some((m) => m.id === medicineId)) throw new DbError('NOT_FOUND');
  const now = nowIso();
  let s = db.stock.find((x) => x.facility_id === facilityId && x.medicine_id === medicineId);
  if (!s) {
    s = { facility_id: facilityId, medicine_id: medicineId, quantity: 0, updated_at: now };
    db.stock.push(s);
  }
  s.quantity += quantity;
  s.updated_at = now;
  db.stock_movements.push({
    id: crypto.randomUUID(),
    facility_id: facilityId,
    medicine_id: medicineId,
    delta: quantity,
    reason: 'receive',
    ref_id: null,
    created_by: userId,
    created_at: now,
  });
  persist();
  return s;
}

/** Today's dispensed prescriptions at this counter (for the pharmacy home list). */
export async function listPharmacistToday(pharmacistId: string, sinceIso: string): Promise<{ prescription_id: string; given_at: string; units: number }[]> {
  const rows: Dispense[] = isLocal()
    ? localDb().dispenses.filter((d) => d.pharmacist_id === pharmacistId && d.given_at >= sinceIso)
    : must(await supabaseAdmin().from('dispenses').select('*').eq('pharmacist_id', pharmacistId).gte('given_at', sinceIso));
  const byRx = new Map<string, { prescription_id: string; given_at: string; units: number }>();
  for (const d of rows) {
    const cur = byRx.get(d.prescription_id) ?? { prescription_id: d.prescription_id, given_at: d.given_at, units: 0 };
    cur.units += d.quantity_given;
    byRx.set(d.prescription_id, cur);
  }
  return [...byRx.values()].sort((a, b) => b.given_at.localeCompare(a.given_at));
}
