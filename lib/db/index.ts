/**
 * Data access layer. Every function has two implementations:
 *   - Supabase (production): supabase-js with the service-role key, multi-step writes via SQL RPCs.
 *   - Local (zero-setup demo): in-memory dataset from lib/db/local.ts.
 * The driver is chosen by env.dbMode (DB_MODE, or auto-detected from Supabase keys).
 *
 * Pages and API routes must import from '@/lib/db' only, never from a driver directly.
 */
export * from './staff';
export * from './patients';
export * from './medicines';
export * from './prescriptions';
export * from './pharmacy';
export * from './analytics';
export * from './sms';
export { DbError } from './core';
