/**
 * Local driver: the whole dataset in memory, seeded from lib/seed on first use and persisted
 * to `.data/db.json` (or /tmp on Vercel) so a dev-server restart keeps your demo state.
 *
 * This exists so the app runs with ZERO setup. For a real deployment use Supabase:
 * on serverless hosts each instance has its own copy, so state is not shared reliably.
 *
 * Because Node runs JS single-threaded and every mutation here is synchronous,
 * each mutating function is effectively one atomic transaction.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Dataset } from '../types';
import { generateSeed } from '../seed/generate';

const DIR = process.env.VERCEL ? '/tmp/setu' : path.join(process.cwd(), '.data');
const FILE = path.join(DIR, 'db.json');

// Survive Next.js dev hot-reloads by parking the store on globalThis.
const g = globalThis as unknown as { __setuDb?: Dataset; __setuDbTimer?: NodeJS.Timeout };

export function localDb(): Dataset {
  if (g.__setuDb) return g.__setuDb;
  try {
    g.__setuDb = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Dataset;
  } catch {
    g.__setuDb = generateSeed();
    persistNow();
  }
  return g.__setuDb;
}

/** Debounced write-to-disk after a mutation. */
export function persist() {
  if (g.__setuDbTimer) clearTimeout(g.__setuDbTimer);
  g.__setuDbTimer = setTimeout(persistNow, 200);
}

function persistNow() {
  try {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(g.__setuDb));
  } catch (e) {
    console.warn('[setu] could not persist local db:', (e as Error).message);
  }
}

/** Replace the store with a fresh seed (used by `npm run seed:local` and the reset endpoint). */
export function resetLocalDb(): Dataset {
  g.__setuDb = generateSeed();
  persistNow();
  return g.__setuDb;
}
