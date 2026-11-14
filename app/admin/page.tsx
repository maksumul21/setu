import type { Metadata } from 'next';
import ComingSoon from '@/components/ComingSoon';
import { requireRole } from '@/lib/auth';
import { dbHealth } from '@/lib/db';

export const metadata: Metadata = { title: 'অ্যাডমিন' };
export const dynamic = 'force-dynamic';

const LABELS: Record<string, string> = {
  facilities: 'হাসপাতাল',
  users: 'কর্মী',
  patients: 'রোগী',
  medicines: 'ওষুধ',
  prescriptions: 'প্রেসক্রিপশন',
  dispenses: 'বিতরণ',
  stock: 'স্টক সারি',
};

export default async function AdminHome() {
  await requireRole('admin');
  const { mode, counts } = await dbHealth();
  return (
    <ComingSoon title="ড্যাশবোর্ড" icon="chart" phase={5}>
      <p className="mt-2 text-slate-600">
        ডেটাবেস: <span className="font-semibold">{mode === 'local' ? 'লোকাল ডেমো স্টোর' : 'Supabase'}</span>
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Object.entries(counts).map(([k, v]) => (
          <div key={k} className="card p-4">
            <div className="text-sm text-slate-500">{LABELS[k] ?? k}</div>
            <div className="text-2xl font-bold text-slate-900">{v.toLocaleString('bn-BD')}</div>
          </div>
        ))}
      </div>
    </ComingSoon>
  );
}
