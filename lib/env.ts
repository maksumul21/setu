/**
 * Central place to read environment configuration (server side only).
 * Every mode defaults to the "works with zero keys" option.
 */

const bool = (v: string | undefined, fallback: boolean) =>
  v === undefined || v === '' ? fallback : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());

export const env = {
  /** Show the three one-click role login buttons. */
  demoMode: bool(process.env.DEMO_MODE, true),

  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',

  /**
   * DB_MODE=supabase|local. When unset we use Supabase if its keys are present,
   * otherwise the built-in local store (seeded automatically, persisted to .data/).
   */
  get dbMode(): 'supabase' | 'local' {
    const explicit = process.env.DB_MODE;
    if (explicit === 'supabase' || explicit === 'local') return explicit;
    return this.supabaseUrl && this.supabaseServiceKey ? 'supabase' : 'local';
  },

  aiMode: (process.env.AI_MODE === 'live' ? 'live' : 'mock') as 'mock' | 'live',
  smsMode: (process.env.SMS_MODE === 'live' ? 'live' : 'mock') as 'mock' | 'live',

  /** Public base URL used inside SMS links. */
  appUrl: (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
};
