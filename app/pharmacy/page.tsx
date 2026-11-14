import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { listPharmacistToday } from '@/lib/db';
import { bdDayStart, bn, fmtTime } from '@/lib/time';
import VerifyForm from './VerifyForm';

export const metadata: Metadata = { title: 'ফার্মেসি' };
export const dynamic = 'force-dynamic';

export default async function PharmacyHome() {
  const s = await requireRole('pharmacist', 'admin');
  const today = s.role === 'pharmacist' ? await listPharmacistToday(s.uid, bdDayStart().toISOString()) : [];

  return (
    <div className="page flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="h1">প্রেসক্রিপশন যাচাই</h1>
        <p className="mt-1 text-slate-600">রোগীর কোড ও তার ফোন নম্বরের শেষ ৪ অঙ্ক দিন, অথবা QR স্ক্যান করুন</p>
      </div>
      {s.role === 'admin' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
          আপনি অ্যাডমিন হিসেবে দেখছেন। ওষুধ দিতে ফার্মাসিস্ট হিসেবে লগইন করুন।
        </div>
      )}
      <VerifyForm />

      {s.role === 'pharmacist' && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
            আজ দেওয়া হয়েছে
            <span className="rounded-full bg-slate-100 px-2 text-sm text-slate-600">{bn(today.length)}</span>
          </h2>
          {today.length === 0 ? (
            <p className="card text-slate-500">আজ এখনো কোনো ওষুধ দেওয়া হয়নি।</p>
          ) : (
            <ul className="card divide-y divide-slate-100 p-0">
              {today.slice(0, 20).map((d) => (
                <li key={d.prescription_id}>
                  <Link href={`/pharmacy/rx/${d.prescription_id}`} className="flex items-center justify-between px-4 py-3 hover:bg-slate-50">
                    <span className="text-slate-600">{fmtTime(d.given_at)}</span>
                    <span className="font-semibold text-slate-800">{bn(d.units)} ইউনিট</span>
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
