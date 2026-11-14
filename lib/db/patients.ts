/** Patients: search, lookup, create. */
import 'server-only';
import type { Patient, Sex } from '../types';
import { DbError, isLocal, localDb, must, nowIso, persist, sanitizeFilter, supabaseAdmin } from './core';
import { normalizePhone } from './staff';

export async function getPatient(id: string): Promise<Patient | null> {
  if (isLocal()) return localDb().patients.find((p) => p.id === id) ?? null;
  return must(await supabaseAdmin().from('patients').select('*').eq('id', id).maybeSingle());
}

/**
 * Search by Health ID, phone (any part) or name. Digits-only queries match phone/Health ID;
 * anything else matches name. Returns at most `limit` rows.
 */
export async function searchPatients(query: string, limit = 10): Promise<Patient[]> {
  const q = sanitizeFilter(query);
  if (q.length < 2) return [];
  const digits = q.replace(/\D/g, '');
  const isNumeric = /^[\d\s+-]+$/.test(q) || /^BD\d*$/i.test(q);

  if (isLocal()) {
    const lc = q.toLowerCase();
    return localDb()
      .patients.filter((p) =>
        isNumeric
          ? (digits.length >= 3 && p.phone.includes(digits)) || p.health_id.toLowerCase().includes(lc)
          : p.name.toLowerCase().includes(lc),
      )
      .slice(0, limit);
  }
  const sb = supabaseAdmin().from('patients').select('*').limit(limit);
  const res = isNumeric
    ? await sb.or(`health_id.ilike.%${q}%${digits.length >= 3 ? `,phone.ilike.%${digits}%` : ''}`)
    : await sb.ilike('name', `%${q}%`);
  return must(res);
}

export interface NewPatient {
  health_id?: string | null;
  name: string;
  age: number | null;
  sex: Sex | null;
  phone: string;
}

/** Creates a patient. Generates a Health ID ("BD" + 10 digits) when none is given. */
export async function createPatient(input: NewPatient): Promise<Patient> {
  const phone = normalizePhone(input.phone);
  let health_id = input.health_id?.trim().toUpperCase() || null;

  const exists = async (hid: string) =>
    isLocal()
      ? localDb().patients.some((p) => p.health_id === hid)
      : Boolean(must(await supabaseAdmin().from('patients').select('id').eq('health_id', hid).maybeSingle()));

  if (health_id) {
    if (await exists(health_id)) throw new DbError('DUPLICATE_HEALTH_ID', 'এই Health ID আগে থেকেই আছে');
  } else {
    do {
      health_id = 'BD' + String(Math.floor(2_000_000_000 + Math.random() * 7_999_999_999)).slice(0, 10);
    } while (await exists(health_id));
  }

  const row = { health_id, name: input.name.trim(), age: input.age, sex: input.sex, phone };
  if (isLocal()) {
    const p: Patient = { id: crypto.randomUUID(), created_at: nowIso(), ...row };
    localDb().patients.push(p);
    persist();
    return p;
  }
  return must(await supabaseAdmin().from('patients').insert(row).select('*').single());
}
