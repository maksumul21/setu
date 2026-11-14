/** Shared helpers for the data-access modules in lib/db. */
import 'server-only';
import { env } from '../env';

export { localDb, persist } from './local';
export { must, supabaseAdmin } from './supabase';

export const isLocal = () => env.dbMode === 'local';

export const nowIso = () => new Date().toISOString();

/** Strip characters that have meaning in PostgREST filter strings (.or(), ilike patterns). */
export function sanitizeFilter(q: string) {
  return q.replace(/[,()%*\\:"']/g, ' ').trim();
}

/** Map RPC/driver error codes (raised as exceptions in SQL) to a typed error. */
export class DbError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
  }
}

export function rpcError(e: { message: string }): DbError {
  const code = e.message.match(/[A-Z_]{4,}/)?.[0] ?? 'DB_ERROR';
  return new DbError(code, e.message);
}
