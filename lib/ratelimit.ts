/**
 * Tiny in-memory fixed-window limiter (per server instance). Used to slow down guessing of
 * code + last-4 combinations at the pharmacy. On multi-instance deployments use a shared store
 * (e.g. Supabase table or Upstash) instead — noted in README.
 */
const g = globalThis as unknown as { __setuRl?: Map<string, { count: number; reset: number }> };
const buckets = (g.__setuRl ??= new Map());

/** Returns true if allowed. `max` attempts per `windowMs` per key. */
export function hit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  b.count++;
  return b.count <= max;
}
