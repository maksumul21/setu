/**
 * Seed script.
 *   npm run seed:local            → regenerate the local demo store (.data/db.json)
 *   npm run seed                  → push the seed into Supabase (empty DB only)
 *   npm run seed -- --reset       → WIPE all Setu tables in Supabase, then seed
 *
 * Reads .env.local / .env for NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { generateSeed } from '../lib/seed/generate';

for (const f of ['.env.local', '.env']) {
  if (fs.existsSync(f)) process.loadEnvFile(f);
}

const args = new Set(process.argv.slice(2));

async function seedLocal() {
  const dir = path.join(process.cwd(), '.data');
  fs.mkdirSync(dir, { recursive: true });
  const data = generateSeed();
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(data));
  console.log(`Local store written to .data/db.json (${data.prescriptions.length} prescriptions).`);
  console.log('Restart `npm run dev` so the running server picks it up.');
}

// FK order for inserts (reverse for deletes).
const ORDER = [
  'facilities',
  'users',
  'patients',
  'medicines',
  'prescriptions',
  'prescription_items',
  'dispenses',
  'stock',
  'stock_movements',
  'sms_log',
  'complaints',
] as const;

async function seedSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or use `npm run seed:local`).');
    process.exit(1);
  }
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const { count, error } = await sb.from('prescriptions').select('*', { count: 'exact', head: true });
  if (error) throw new Error(`Cannot reach tables — did you run supabase/migrations/0001_init.sql? (${error.message})`);
  if ((count ?? 0) > 0 && !args.has('--reset')) {
    console.error(`Database already has ${count} prescriptions. Re-run with --reset to wipe and reseed.`);
    process.exit(1);
  }

  if (args.has('--reset')) {
    for (const t of [...ORDER].reverse()) {
      // stock has a composite key; every other table has id.
      const col = t === 'stock' ? 'facility_id' : 'id';
      const { error: e } = await sb.from(t).delete().not(col, 'is', null);
      if (e) throw new Error(`wipe ${t}: ${e.message}`);
    }
    console.log('Wiped existing data.');
  }

  const data = generateSeed();
  for (const t of ORDER) {
    const rows = data[t] as unknown as Record<string, unknown>[];
    for (let i = 0; i < rows.length; i += 500) {
      const { error: e } = await sb.from(t).insert(rows.slice(i, i + 500));
      if (e) throw new Error(`insert ${t}: ${e.message}`);
    }
    console.log(`  ${t}: ${rows.length}`);
  }
  console.log('Supabase seeded.');
}

(args.has('--local') ? seedLocal() : seedSupabase()).catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
