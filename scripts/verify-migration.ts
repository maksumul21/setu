/**
 * Dev check: applies supabase/migrations/*.sql to an in-process Postgres (PGlite),
 * loads the seed, and exercises the RPCs — so the Supabase path is tested without a Supabase project.
 * Run: npm run verify:sql
 */
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { generateSeed, DEMO_IDS } from '../lib/seed/generate';

async function main() {
  const db = new PGlite({ extensions: { pg_trgm } });
  // Roles that exist in Supabase and that the migration revokes from.
  await db.exec(`create role anon; create role authenticated;`);
  const dir = 'supabase/migrations';
  for (const f of fs.readdirSync(dir).sort()) {
    // pgcrypto is not bundled in PGlite; gen_random_uuid() is core in PG13+ anyway.
    await db.exec(fs.readFileSync(path.join(dir, f), 'utf8').replace('create extension if not exists pgcrypto;', ''));
    console.log('applied', f);
  }

  const data = generateSeed();
  for (const [table, rows] of Object.entries(data)) {
    for (const r of rows as Record<string, unknown>[]) {
      const cols = Object.keys(r);
      await db.query(
        `insert into ${table} (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')})`,
        cols.map((c) => r[c]),
      );
    }
  }
  console.log('seed loaded');

  const patient = data.patients[0];
  const m = data.medicines.find((x) => x.brand_name === 'Napa' && x.form === 'tablet')!;
  const items = [{ medicine_id: m.id, dose: 1, frequency_per_day: 3, duration_days: 5, quantity: 15 }];
  const rx = (
    await db.query<{ id: string; code: string }>(`select * from create_prescription($1,$2,$3,'manual',$4::jsonb)`, [
      patient.id,
      DEMO_IDS.doctor,
      DEMO_IDS.facilityRmch,
      JSON.stringify(items),
    ])
  ).rows[0];
  console.log('created rx code', rx.code);

  const qty = async () =>
    (
      await db.query<{ quantity: number }>(`select quantity from stock where facility_id=$1 and medicine_id=$2`, [
        DEMO_IDS.facilityRmch,
        m.id,
      ])
    ).rows[0].quantity;
  const give = JSON.stringify([{ medicine_id: m.id, quantity_given: 15 }]);
  const before = await qty();
  const d = await db.query(`select * from dispense_prescription($1,$2,$3,$4::jsonb)`, [rx.id, DEMO_IDS.pharmacist, DEMO_IDS.facilityRmch, give]);
  console.log('dispensed rows', d.rows.length, 'stock', before, '->', await qty());

  try {
    await db.query(`select * from dispense_prescription($1,$2,$3,$4::jsonb)`, [rx.id, DEMO_IDS.pharmacist, DEMO_IDS.facilityRmch, give]);
    throw new Error('second dispense should have failed');
  } catch (e) {
    const msg = (e as Error).message;
    if (!msg.includes('ALREADY_USED')) throw e;
    console.log('second dispense rejected:', msg);
  }

  const s = await db.query<{ quantity: number }>(`select * from receive_stock($1,$2,100,$3)`, [DEMO_IDS.facilityRmch, m.id, DEMO_IDS.pharmacist]);
  console.log('receive_stock ok, now', s.rows[0].quantity);

  const fuzzy = await db.query(
    `select brand_name from medicines where lower(generic_name||' '||coalesce(brand_name,'')) % 'amoxicilin moxacil' limit 3`,
  );
  console.log('trigram search rows', fuzzy.rows.length);
  console.log('ALL SQL CHECKS PASSED');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
