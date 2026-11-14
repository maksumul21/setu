import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Icon } from '@/components/Icon';
import { getPublicPrescriptionByCode } from '@/lib/db';
import { qrSvg, patientLink } from '@/lib/qr';
import { unitLabelBn } from '@/lib/quantity';
import { hit } from '@/lib/ratelimit';
import { bn, fmtDate } from '@/lib/time';

export const metadata: Metadata = { title: 'আমার প্রেসক্রিপশন', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/**
 * Public patient view (the link in the SMS). No login. Shows ONLY the code, QR, status and
 * medicines — never the patient's name, phone, doctor or any other personal data.
 * Collecting medicine still requires the last 4 digits of the patient's phone at the pharmacy.
 */
export default async function PatientRxPage({ params }: { params: { code: string } }) {
  const code = params.code;
  const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const allowed = hit(`p:${ip}`, 60, 10 * 60_000); // slow down code enumeration

  const rx = /^\d{4}$/.test(code) && allowed ? await getPublicPrescriptionByCode(code) : null;

  if (!rx) {
    return (
      <div className="page max-w-md text-center">
        <div className="card flex flex-col items-center gap-3">
          <Icon name="alert" className="h-10 w-10 text-slate-400" />
          <h1 className="text-xl font-bold">{allowed ? 'প্রেসক্রিপশন পাওয়া যায়নি' : 'অনেকবার চেষ্টা করা হয়েছে'}</h1>
          <p className="text-slate-600">{allowed ? 'SMS-এর লিংকটি আবার দেখুন।' : 'কিছুক্ষণ পরে আবার চেষ্টা করুন।'}</p>
        </div>
      </div>
    );
  }

  const active = rx.status === 'active';
  const qr = active ? await qrSvg(patientLink(rx.code)) : null;

  return (
    <div className="page flex max-w-md flex-col gap-4">
      <div className="card flex flex-col items-center gap-3 text-center">
        <div className="text-sm font-medium text-brand-700">সেতু · ডিজিটাল প্রেসক্রিপশন</div>
        {active ? (
          <>
            <div className="text-sm text-slate-500">ফার্মেসিতে এই কোডটি দেখান</div>
            <div className="font-mono text-7xl font-bold tracking-[0.2em] text-slate-900">{rx.code}</div>
            {/* QR generated server-side from a fixed URL */}
            <div className="h-52 w-52" dangerouslySetInnerHTML={{ __html: qr! }} />
            <div className="text-sm text-slate-600">মেয়াদ: {fmtDate(rx.expires_at)} পর্যন্ত · ফার্মেসি আপনার ফোন নম্বরের শেষ ৪ অঙ্ক জিজ্ঞেস করবে</div>
          </>
        ) : (
          <div className={`w-full rounded-xl px-4 py-4 text-lg font-bold text-white ${rx.status === 'dispensed' ? 'bg-slate-600' : 'bg-amber-600'}`}>
            {rx.status === 'dispensed' ? 'এই প্রেসক্রিপশনের ওষুধ দেওয়া হয়েছে' : 'এই প্রেসক্রিপশনের মেয়াদ শেষ'}
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="mb-2 text-lg font-semibold">ওষুধ</h2>
        <ul className="divide-y divide-slate-100">
          {rx.items.map((i) => (
            <li key={i.id} className="py-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg font-semibold text-slate-900">
                  {i.medicine.brand_name ?? i.medicine.generic_name} <span className="text-base font-normal text-slate-600">{i.medicine.strength}</span>
                </span>
                <span className="shrink-0 text-slate-600">
                  {bn(i.quantity)} {unitLabelBn(i.medicine.form)}
                </span>
              </div>
              <div className="text-slate-700">
                {bn(i.dose)} টি করে দিনে {bn(i.frequency_per_day)} বার, {bn(i.duration_days)} দিন
                {i.instructions && ` · ${i.instructions}`}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">লেখা হয়েছে {fmtDate(rx.created_at)}। কোনো প্রশ্ন থাকলে ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন।</p>
      </div>
    </div>
  );
}
