import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { requireRole } from '@/lib/auth';
import { getDispensesFor, getPrescriptionDetail, getStockFor, type PrescriptionDetail } from '@/lib/db';
import { unitLabelBn } from '@/lib/quantity';
import { bn, fmtDate, fmtDateTime } from '@/lib/time';
import DispenseForm from './DispenseForm';

export const metadata: Metadata = { title: 'যাচাইয়ের ফল' };
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEX_BN = { male: 'পুরুষ', female: 'মহিলা', other: 'অন্যান্য' } as const;

/** Big full-width status banner — readable from across the counter. */
function Banner({ ok, title, detail }: { ok: boolean; title: string; detail?: string }) {
  return (
    <div
      role="status"
      className={`flex items-center gap-4 rounded-2xl p-6 text-white shadow-sm ${ok ? 'bg-green-600' : 'bg-red-600'}`}
    >
      <span className="rounded-full bg-white/20 p-3">
        <Icon name={ok ? 'check' : 'alert'} className="h-10 w-10" />
      </span>
      <div>
        <div className="text-4xl font-bold">{title}</div>
        {detail && <div className="mt-1 text-lg text-white/90">{detail}</div>}
      </div>
    </div>
  );
}

function PatientCard({ rx }: { rx: PrescriptionDetail }) {
  const p = rx.patient;
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="text-xl font-bold">{p.name}</div>
        <div className="text-sm text-slate-500">
          {p.age != null && `${bn(p.age)} বছর · `}
          {p.sex && `${SEX_BN[p.sex]} · `}ফোন ••••••{p.phone.slice(-4)}
        </div>
      </div>
      <div className="text-right text-sm text-slate-500">
        <div>{rx.doctor.name}</div>
        <div>
          {rx.facility.name} · {fmtDate(rx.created_at)}
        </div>
      </div>
    </div>
  );
}

const BackButton = () => (
  <Link href="/pharmacy" className="btn-primary min-h-[56px] text-lg">
    পরের রোগী →
  </Link>
);

export default async function PharmacyRxPage({ params }: { params: { id: string } }) {
  const s = await requireRole('pharmacist', 'admin');
  const rx = UUID_RE.test(params.id) ? await getPrescriptionDetail(params.id) : null;

  if (!rx) {
    return (
      <div className="page flex max-w-3xl flex-col gap-5">
        <Banner ok={false} title="পাওয়া যায়নি" detail="কোড বা ফোন নম্বরের শেষ ৪ অঙ্ক মেলেনি। রোগীকে SMS-টি আবার দেখাতে বলুন।" />
        <Link href="/pharmacy" className="btn-secondary min-h-[56px]">
          আবার চেষ্টা করুন
        </Link>
      </div>
    );
  }

  if (rx.status === 'dispensed') {
    const given = await getDispensesFor(rx.id);
    return (
      <div className="page flex max-w-3xl flex-col gap-5">
        <Banner ok={false} title="আগেই ব্যবহৃত" detail={rx.dispensed_at ? `ওষুধ দেওয়া হয়েছে: ${fmtDateTime(rx.dispensed_at)}` : undefined} />
        <PatientCard rx={rx} />
        <div className="card">
          <h2 className="mb-2 font-semibold">যা দেওয়া হয়েছিল</h2>
          <ul className="divide-y divide-slate-100">
            {rx.items.map((i) => {
              const q = given.filter((d) => d.medicine_id === i.medicine_id).reduce((a, d) => a + d.quantity_given, 0);
              return (
                <li key={i.id} className="flex justify-between py-2">
                  <span>
                    {i.medicine.brand_name ?? i.medicine.generic_name} {i.medicine.strength}
                  </span>
                  <span className="font-semibold">
                    {bn(q)} / {bn(i.quantity)} {unitLabelBn(i.medicine.form)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <BackButton />
      </div>
    );
  }

  if (rx.status === 'expired') {
    return (
      <div className="page flex max-w-3xl flex-col gap-5">
        <Banner ok={false} title="মেয়াদ শেষ" detail={`মেয়াদ ছিল ${fmtDate(rx.expires_at)} পর্যন্ত। রোগীকে আবার ডাক্তার দেখাতে বলুন।`} />
        <PatientCard rx={rx} />
        <BackButton />
      </div>
    );
  }

  // Active → valid.
  const stock = s.facility_id ? await getStockFor(s.facility_id, rx.items.map((i) => i.medicine_id)) : new Map<string, number>();
  return (
    <div className="page flex max-w-3xl flex-col gap-5">
      <Banner ok title="বৈধ" detail={`কোড ${rx.code} · মেয়াদ ${fmtDate(rx.expires_at)} পর্যন্ত`} />
      <PatientCard rx={rx} />
      <DispenseForm
        prescriptionId={rx.id}
        canDispense={s.role === 'pharmacist' && Boolean(s.facility_id)}
        lines={rx.items.map((i) => ({
          medicine_id: i.medicine_id,
          name: `${i.medicine.brand_name ?? i.medicine.generic_name} ${i.medicine.strength ?? ''}`.trim(),
          generic: i.medicine.generic_name,
          is_antibiotic: i.medicine.is_antibiotic,
          unit: unitLabelBn(i.medicine.form),
          prescribed: i.quantity,
          schedule: `${bn(i.dose)} টি · দিনে ${bn(i.frequency_per_day)} বার · ${bn(i.duration_days)} দিন${i.instructions ? ` · ${i.instructions}` : ''}`,
          stock: stock.get(i.medicine_id) ?? 0,
        }))}
      />
    </div>
  );
}
