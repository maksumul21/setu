/**
 * Loads the slice of data the admin dashboard and theft flags need.
 * MVP approach: fetch rows and aggregate in JS (fine for a district's few thousand rows/month).
 * At national scale this should become SQL views / materialized aggregates.
 */
import 'server-only';
import type { Complaint, Dispense, Facility, Prescription, SmsLog, Stock, StockMovement, User } from '../types';
import { isLocal, localDb, must, supabaseAdmin } from './core';
import { listMedicines } from './medicines';
import type { Medicine } from '../types';

export interface AnalyticsData {
  now: number;
  facilities: Facility[];
  users: Pick<User, 'id' | 'name' | 'role' | 'facility_id'>[];
  medicines: Medicine[];
  /** Prescriptions in the window, with their medicine ids. */
  prescriptions: (Pick<Prescription, 'id' | 'patient_id' | 'facility_id' | 'status' | 'created_at' | 'code'> & {
    medicine_ids: string[];
  })[];
  /** ALL dispenses (needed for the stock reconciliation). */
  dispenses: Dispense[];
  /** prescription id → patient id for every dispensed prescription (for repeat-antibiotic checks). */
  rxPatient: Map<string, string>;
  stock: Stock[];
  /** ALL ledger rows except dispenses (opening/receive/adjust). */
  movements: Pick<StockMovement, 'facility_id' | 'medicine_id' | 'delta' | 'reason'>[];
  flaggedSms: SmsLog[];
  complaints: Complaint[];
}

export async function loadAnalytics(windowDays = 15): Promise<AnalyticsData> {
  const now = Date.now();
  const since = new Date(now - windowDays * 24 * 3600_000).toISOString();
  const medicines = await listMedicines();

  if (isLocal()) {
    const db = localDb();
    const itemsByRx = new Map<string, string[]>();
    for (const i of db.prescription_items) itemsByRx.set(i.prescription_id, [...(itemsByRx.get(i.prescription_id) ?? []), i.medicine_id]);
    return {
      now,
      facilities: db.facilities,
      users: db.users,
      medicines,
      prescriptions: db.prescriptions
        .filter((p) => p.created_at >= since)
        .map((p) => ({ ...p, medicine_ids: itemsByRx.get(p.id) ?? [] })),
      dispenses: db.dispenses,
      rxPatient: new Map(db.prescriptions.filter((p) => p.status === 'dispensed').map((p) => [p.id, p.patient_id])),
      stock: db.stock,
      movements: db.stock_movements.filter((m) => m.reason !== 'dispense'),
      flaggedSms: db.sms_log.filter((s) => s.flagged),
      complaints: db.complaints,
    };
  }

  const sb = supabaseAdmin();
  const [facilities, users, rxRows, dispenses, rxPat, stock, movements, flaggedSms, complaints] = await Promise.all([
    sb.from('facilities').select('*').then(must),
    sb.from('users').select('id, name, role, facility_id').then(must),
    sb
      .from('prescriptions')
      .select('id, patient_id, facility_id, status, created_at, code, prescription_items(medicine_id)')
      .gte('created_at', since)
      .limit(50_000)
      .then(must),
    sb.from('dispenses').select('*').limit(100_000).then(must),
    sb.from('prescriptions').select('id, patient_id').eq('status', 'dispensed').limit(100_000).then(must),
    sb.from('stock').select('*').limit(50_000).then(must),
    sb.from('stock_movements').select('facility_id, medicine_id, delta, reason').neq('reason', 'dispense').limit(100_000).then(must),
    sb.from('sms_log').select('*').eq('flagged', true).limit(5000).then(must),
    sb.from('complaints').select('*').limit(5000).then(must),
  ]);
  type RxRow = Pick<Prescription, 'id' | 'patient_id' | 'facility_id' | 'status' | 'created_at' | 'code'> & {
    prescription_items: { medicine_id: string }[];
  };
  return {
    now,
    facilities: facilities as Facility[],
    users: users as AnalyticsData['users'],
    medicines,
    prescriptions: (rxRows as RxRow[]).map(({ prescription_items, ...p }) => ({
      ...p,
      medicine_ids: prescription_items.map((i) => i.medicine_id),
    })),
    dispenses: dispenses as Dispense[],
    rxPatient: new Map((rxPat as { id: string; patient_id: string }[]).map((r) => [r.id, r.patient_id])),
    stock: stock as Stock[],
    movements: movements as AnalyticsData['movements'],
    flaggedSms: flaggedSms as SmsLog[],
    complaints: complaints as Complaint[],
  };
}
