/** Medicine catalogue: cached in memory (it is small and rarely changes) and searched with lib/match. */
import 'server-only';
import { rankMedicines } from '../match';
import type { Medicine } from '../types';
import { isLocal, localDb, must, supabaseAdmin } from './core';

const CACHE_MS = 5 * 60_000;
const g = globalThis as unknown as { __setuMeds?: { at: number; rows: Medicine[] } };

export async function listMedicines(): Promise<Medicine[]> {
  if (isLocal()) return localDb().medicines;
  if (g.__setuMeds && Date.now() - g.__setuMeds.at < CACHE_MS) return g.__setuMeds.rows;
  const rows = must(await supabaseAdmin().from('medicines').select('*').order('generic_name').limit(5000)) as Medicine[];
  g.__setuMeds = { at: Date.now(), rows };
  return rows;
}

export async function searchMedicines(query: string, limit = 8): Promise<Medicine[]> {
  return rankMedicines(query, await listMedicines(), limit).map((r) => r.medicine);
}

export async function getMedicinesByIds(ids: string[]): Promise<Map<string, Medicine>> {
  const all = await listMedicines();
  const want = new Set(ids);
  return new Map(all.filter((m) => want.has(m.id)).map((m) => [m.id, m]));
}
