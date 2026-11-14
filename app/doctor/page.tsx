import type { Metadata } from 'next';
import Link from 'next/link';
import StatusBadge from '@/components/StatusBadge';
import { requireRole } from '@/lib/auth';
import { listDoctorToday } from '@/lib/db';
import { shortMedName } from '@/lib/match';
import { bn, fmtTime } from '@/lib/time';
import PatientFinder from './PatientFinder';

export const metadata: Metadata = { title: 'ডাক্তার' };
export const dynamic = 'force-dynamic';

export default async function DoctorHome() {
  const s = await requireRole('doctor', 'admin');
  const today = s.role === 'doctor' ? await listDoctorToday(s.uid) : [];

  return (
    <div className="page flex flex-col gap-6">
      <div>
        <h1 className="h1">রোগী খুঁজুন</h1>
        <p className="mt-1 text-slate-600">Health ID বা মোবাইল নম্বর দিয়ে খুঁজুন, অথবা নতুন রোগী যোগ করুন</p>
      </div>

      {s.role === 'admin' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
          আপনি অ্যাডমিন হিসেবে দেখছেন। প্রেসক্রিপশন লিখতে ডাক্তার হিসেবে লগইন করুন।
        </div>
      )}

      <PatientFinder canCreate={s.role === 'doctor'} />

      {s.role === 'doctor' && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
            আজকের রোগী
            <span className="rounded-full bg-slate-100 px-2 text-sm text-slate-600">{bn(today.length)}</span>
          </h2>
          {today.length === 0 ? (
            <p className="card text-slate-500">আজ এখনো কোনো প্রেসক্রিপশন লেখা হয়নি।</p>
          ) : (
            <ul className="card divide-y divide-slate-100 p-0">
              {today.map((rx) => (
                <li key={rx.id}>
                  <Link href={`/doctor/rx/${rx.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                    <div className="w-16 shrink-0 text-sm text-slate-500">{fmtTime(rx.created_at)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900">{rx.patient?.name}</div>
                      <div className="truncate text-sm text-slate-500">{rx.items.map((i) => shortMedName(i.medicine)).join(', ')}</div>
                    </div>
                    <div className="hidden font-mono text-lg font-bold tracking-widest text-slate-700 sm:block">{rx.code}</div>
                    <StatusBadge status={rx.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
