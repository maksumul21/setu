/** Staff (users), facilities and DB health. */
import 'server-only';
import type { Facility, User } from '../types';
import { isLocal, localDb, must, supabaseAdmin } from './core';

// ------------------------------------------------------------------ users & facilities

export async function getUser(id: string): Promise<User | null> {
  if (isLocal()) return localDb().users.find((u) => u.id === id) ?? null;
  return must(await supabaseAdmin().from('users').select('*').eq('id', id).maybeSingle());
}

/** Phone may arrive as +8801XXXXXXXXX (Supabase Auth) or 01XXXXXXXXX; normalise to local form. */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('880')) return '0' + digits.slice(3);
  return digits;
}

export async function getUserByPhone(phone: string): Promise<User | null> {
  const p = normalizePhone(phone);
  if (isLocal()) return localDb().users.find((u) => u.phone === p) ?? null;
  return must(await supabaseAdmin().from('users').select('*').eq('phone', p).maybeSingle());
}

/** First user with the given role — used by the demo login buttons. */
export async function getDemoUser(role: User['role']): Promise<User | null> {
  if (isLocal()) return localDb().users.find((u) => u.role === role) ?? null;
  const rows = must(
    await supabaseAdmin().from('users').select('*').eq('role', role).order('phone', { ascending: true }).limit(1),
  );
  return rows[0] ?? null;
}

export async function getFacility(id: string | null): Promise<Facility | null> {
  if (!id) return null;
  if (isLocal()) return localDb().facilities.find((f) => f.id === id) ?? null;
  return must(await supabaseAdmin().from('facilities').select('*').eq('id', id).maybeSingle());
}

export async function listFacilities(): Promise<Facility[]> {
  if (isLocal()) return localDb().facilities;
  return must(await supabaseAdmin().from('facilities').select('*').order('name'));
}

// ------------------------------------------------------------------ health

/** Row counts for the status endpoint — confirms the DB is reachable and seeded. */
export async function dbHealth(): Promise<{ mode: string; counts: Record<string, number> }> {
  const tables = ['facilities', 'users', 'patients', 'medicines', 'prescriptions', 'dispenses', 'stock'] as const;
  if (isLocal()) {
    const db = localDb();
    return { mode: 'local', counts: Object.fromEntries(tables.map((t) => [t, db[t].length])) };
  }
  const sb = supabaseAdmin();
  const counts: Record<string, number> = {};
  for (const t of tables) {
    const { count, error } = await sb.from(t).select('*', { count: 'exact', head: true });
    if (error) throw new Error(`${t}: ${error.message}`);
    counts[t] = count ?? 0;
  }
  return { mode: 'supabase', counts };
}
