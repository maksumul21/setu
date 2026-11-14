/** Prescriptions: create (atomic, unique active code), read with items, per-patient history, doctor's day list. */
import 'server-only';
import { bdDayStart } from '../time';
import type { Facility, InputMode, Medicine, Patient, Prescription, PrescriptionItem, User } from '../types';
import { DbError, isLocal, localDb, must, persist, rpcError, supabaseAdmin } from './core';

export type ItemWithMedicine = PrescriptionItem & { medicine: Medicine };

export interface PrescriptionDetail extends Prescription {
  items: ItemWithMedicine[];
  patient: Patient;
  doctor: Pick<User, 'id' | 'name' | 'bmdc_reg_no'>;
  facility: Facility;
}

/** A prescription summary for lists (history panel, today's patients). */
export interface PrescriptionSummary extends Prescription {
  items: ItemWithMedicine[];
  patient?: Patient;
}

export interface NewPrescriptionItem {
  medicine_id: string;
  dose: number;
  frequency_per_day: number;
  duration_days: number;
  quantity: number;
  instructions: string | null;
}

const DAY = 24 * 3600_000;

/** Active prescriptions past expires_at become 'expired' (local driver; SQL does this inside RPCs). */
function expireStaleLocal() {
  const now = Date.now();
  let changed = false;
  for (const p of localDb().prescriptions) {
    if (p.status === 'active' && new Date(p.expires_at).getTime() < now) {
      p.status = 'expired';
      changed = true;
    }
  }
  if (changed) persist();
}

/** Effective status: an active row past its expiry is reported as expired even before a sweep runs. */
export function effectiveStatus(p: Pick<Prescription, 'status' | 'expires_at'>): Prescription['status'] {
  return p.status === 'active' && new Date(p.expires_at).getTime() < Date.now() ? 'expired' : p.status;
}

export async function createPrescription(input: {
  patient_id: string;
  doctor_id: string;
  facility_id: string;
  input_mode: InputMode;
  items: NewPrescriptionItem[];
}): Promise<Prescription> {
  if (input.items.length === 0) throw new DbError('EMPTY_PRESCRIPTION');

  if (!isLocal()) {
    const { data, error } = await supabaseAdmin().rpc('create_prescription', {
      p_patient_id: input.patient_id,
      p_doctor_id: input.doctor_id,
      p_facility_id: input.facility_id,
      p_input_mode: input.input_mode,
      p_items: input.items,
    });
    if (error) throw rpcError(error);
    return data as Prescription;
  }

  // Local driver: synchronous block below = one atomic transaction.
  expireStaleLocal();
  const db = localDb();
  const active = new Set(db.prescriptions.filter((p) => p.status === 'active').map((p) => p.code));
  if (active.size >= 9000) throw new DbError('NO_FREE_CODE');
  let code: string;
  do code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  while (active.has(code));

  const now = Date.now();
  const rx: Prescription = {
    id: crypto.randomUUID(),
    code,
    patient_id: input.patient_id,
    doctor_id: input.doctor_id,
    facility_id: input.facility_id,
    status: 'active',
    input_mode: input.input_mode,
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + 7 * DAY).toISOString(),
    dispensed_at: null,
  };
  db.prescriptions.push(rx);
  for (const it of input.items) db.prescription_items.push({ id: crypto.randomUUID(), prescription_id: rx.id, ...it });
  persist();
  return rx;
}

// ------------------------------------------------------------------ reads

function localItems(rxId: string): ItemWithMedicine[] {
  const db = localDb();
  return db.prescription_items
    .filter((i) => i.prescription_id === rxId)
    .map((i) => ({ ...i, medicine: db.medicines.find((m) => m.id === i.medicine_id)! }));
}

type SbItemRow = PrescriptionItem & { medicines: Medicine };
const toItems = (rows: SbItemRow[] | null | undefined): ItemWithMedicine[] =>
  (rows ?? []).map(({ medicines, ...i }) => ({ ...i, medicine: medicines }));

export async function getPrescriptionDetail(id: string): Promise<PrescriptionDetail | null> {
  if (isLocal()) {
    const db = localDb();
    const rx = db.prescriptions.find((p) => p.id === id);
    if (!rx) return null;
    const doctor = db.users.find((u) => u.id === rx.doctor_id)!;
    return {
      ...rx,
      status: effectiveStatus(rx),
      items: localItems(rx.id),
      patient: db.patients.find((p) => p.id === rx.patient_id)!,
      doctor: { id: doctor.id, name: doctor.name, bmdc_reg_no: doctor.bmdc_reg_no },
      facility: db.facilities.find((f) => f.id === rx.facility_id)!,
    };
  }
  const row = must(
    await supabaseAdmin()
      .from('prescriptions')
      .select('*, prescription_items(*, medicines(*)), patients(*), users!prescriptions_doctor_id_fkey(id, name, bmdc_reg_no), facilities(*)')
      .eq('id', id)
      .maybeSingle(),
  ) as (Prescription & { prescription_items: SbItemRow[]; patients: Patient; users: PrescriptionDetail['doctor']; facilities: Facility }) | null;
  if (!row) return null;
  const { prescription_items, patients, users, facilities, ...rx } = row;
  return { ...rx, status: effectiveStatus(rx), items: toItems(prescription_items), patient: patients, doctor: users, facility: facilities };
}

/**
 * Public lookup for /p/[code]: the newest prescription with this code, returned WITHOUT any
 * patient/doctor data — only status, dates and items.
 */
export async function getPublicPrescriptionByCode(
  code: string,
): Promise<Pick<Prescription, 'code' | 'status' | 'created_at' | 'expires_at'> & { items: ItemWithMedicine[] } | null> {
  let row: Prescription | null;
  if (isLocal()) {
    const matches = localDb().prescriptions.filter((p) => p.code === code).sort((a, b) => b.created_at.localeCompare(a.created_at));
    row = matches.find((p) => effectiveStatus(p) === 'active') ?? matches[0] ?? null;
  } else {
    const rows = must(
      await supabaseAdmin().from('prescriptions').select('*').eq('code', code).order('created_at', { ascending: false }).limit(10),
    ) as Prescription[];
    row = rows.find((p) => effectiveStatus(p) === 'active') ?? rows[0] ?? null;
  }
  if (!row) return null;
  const items = isLocal()
    ? localItems(row.id)
    : toItems(must(await supabaseAdmin().from('prescription_items').select('*, medicines(*)').eq('prescription_id', row.id)) as SbItemRow[]);
  return { code: row.code, status: effectiveStatus(row), created_at: row.created_at, expires_at: row.expires_at, items };
}

/** Resolve a prescription_items id or a dispenses id to its prescription id (FHIR single-resource reads). */
export async function prescriptionIdFor(kind: 'item' | 'dispense', id: string): Promise<string | null> {
  if (isLocal()) {
    const db = localDb();
    const row = kind === 'item' ? db.prescription_items.find((i) => i.id === id) : db.dispenses.find((x) => x.id === id);
    return row?.prescription_id ?? null;
  }
  const table = kind === 'item' ? 'prescription_items' : 'dispenses';
  const row = must(await supabaseAdmin().from(table).select('prescription_id').eq('id', id).maybeSingle()) as { prescription_id: string } | null;
  return row?.prescription_id ?? null;
}

/** Most recent prescriptions for a patient (doctor's history panel). */
export async function listPatientPrescriptions(patientId: string, limit = 10): Promise<PrescriptionSummary[]> {
  if (isLocal()) {
    return localDb()
      .prescriptions.filter((p) => p.patient_id === patientId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((p) => ({ ...p, status: effectiveStatus(p), items: localItems(p.id) }));
  }
  const rows = must(
    await supabaseAdmin()
      .from('prescriptions')
      .select('*, prescription_items(*, medicines(*))')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
      .limit(limit),
  ) as (Prescription & { prescription_items: SbItemRow[] })[];
  return rows.map(({ prescription_items, ...p }) => ({ ...p, status: effectiveStatus(p), items: toItems(prescription_items) }));
}

/** Prescriptions this doctor wrote today (Dhaka time), newest first. */
export async function listDoctorToday(doctorId: string): Promise<PrescriptionSummary[]> {
  const since = bdDayStart().toISOString();
  if (isLocal()) {
    const db = localDb();
    return db.prescriptions
      .filter((p) => p.doctor_id === doctorId && p.created_at >= since)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => ({
        ...p,
        status: effectiveStatus(p),
        items: localItems(p.id),
        patient: db.patients.find((x) => x.id === p.patient_id),
      }));
  }
  const rows = must(
    await supabaseAdmin()
      .from('prescriptions')
      .select('*, prescription_items(*, medicines(*)), patients(*)')
      .eq('doctor_id', doctorId)
      .gte('created_at', since)
      .order('created_at', { ascending: false }),
  ) as (Prescription & { prescription_items: SbItemRow[]; patients: Patient })[];
  return rows.map(({ prescription_items, patients, ...p }) => ({
    ...p,
    status: effectiveStatus(p),
    items: toItems(prescription_items),
    patient: patients,
  }));
}
