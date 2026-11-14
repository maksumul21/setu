import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon, type IconName } from '@/components/Icon';
import { requireRole } from '@/lib/auth';
import { loadAnalytics } from '@/lib/db';
import { computeFlags, FLAG_LABEL_BN } from '@/lib/flags';
import { lowStockThreshold } from '@/lib/quantity';
import { bdDayStart, bn, fmtDateTime } from '@/lib/time';
import { AbxChart, VolumeChart, type DayPoint } from './DashboardCharts';

export const metadata: Metadata = { title: 'অ্যাডমিন ড্যাশবোর্ড' };
export const dynamic = 'force-dynamic';

const DAY = 24 * 3600_000;
const dayLabel = new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short' });
const pct = (a: number, b: number) => (b === 0 ? 0 : (a / b) * 100);

function Kpi({ label, value, sub, icon, alert }: { label: string; value: string; sub?: string; icon: IconName; alert?: boolean }) {
  return (
    <div className={`card flex flex-col gap-1 p-4 ${alert ? 'border-red-200 bg-red-50' : ''}`}>
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <Icon name={icon} className={`h-5 w-5 ${alert ? 'text-red-600' : 'text-brand-600'}`} />
        {label}
      </div>
      <div className={`text-3xl font-bold ${alert ? 'text-red-700' : 'text-slate-900'}`}>{value}</div>
      {sub && <div className="text-sm text-slate-500">{sub}</div>}
    </div>
  );
}

export default async function AdminDashboard() {
  await requireRole('admin');
  const d = await loadAnalytics(15);
  const flags = computeFlags(d);
  const abxIds = new Set(d.medicines.filter((m) => m.is_antibiotic).map((m) => m.id));
  const hasAbx = (ids: string[]) => ids.some((id) => abxIds.has(id));

  // ---- daily series (14 days incl. today, Dhaka days)
  const today = bdDayStart(d.now).getTime();
  const series: DayPoint[] = [];
  for (let i = 13; i >= 0; i--) {
    const start = today - i * DAY;
    const end = start + DAY;
    const inDay = (iso: string) => {
      const t = new Date(iso).getTime();
      return t >= start && t < end;
    };
    const rx = d.prescriptions.filter((p) => inDay(p.created_at));
    const dispensedRx = new Set(d.dispenses.filter((x) => inDay(x.given_at)).map((x) => x.prescription_id));
    series.push({
      label: dayLabel.format(new Date(start + 12 * 3600_000)),
      prescriptions: rx.length,
      dispensed: dispensedRx.size,
      abxRate: rx.length ? Math.round(pct(rx.filter((p) => hasAbx(p.medicine_ids)).length, rx.length) * 10) / 10 : null,
    });
  }
  const window14 = d.prescriptions.filter((p) => new Date(p.created_at).getTime() >= today - 13 * DAY);
  const abxAvg = Math.round(pct(window14.filter((p) => hasAbx(p.medicine_ids)).length, window14.length) * 10) / 10;

  // ---- KPIs
  const todayRx = series[series.length - 1];
  const todayUnits = d.dispenses.filter((x) => new Date(x.given_at).getTime() >= today).reduce((a, x) => a + x.quantity_given, 0);
  const openComplaints = d.complaints.filter((c) => c.status === 'open').length;

  // ---- low stock (all facilities), lowest relative level first
  const fac = new Map(d.facilities.map((f) => [f.id, f.name]));
  const med = new Map(d.medicines.map((m) => [m.id, m]));
  const low = d.stock
    .map((s) => ({ s, m: med.get(s.medicine_id)! }))
    .filter(({ s, m }) => m && s.quantity < lowStockThreshold(m.form))
    .sort((a, b) => a.s.quantity / lowStockThreshold(a.m.form) - b.s.quantity / lowStockThreshold(b.m.form));

  return (
    <div className="page flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="h1">ড্যাশবোর্ড</h1>
          <p className="mt-1 text-slate-600">{d.facilities.map((f) => f.name).join(' · ')}</p>
        </div>
        <span className="text-sm text-slate-500">হালনাগাদ: {fmtDateTime(new Date(d.now).toISOString())}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon="stethoscope" label="আজকের প্রেসক্রিপশন" value={bn(todayRx.prescriptions)} sub={`১৪ দিনে মোট ${bn(window14.length)}`} />
        <Kpi icon="pill" label="ওষুধ দেওয়া (আজ)" value={bn(todayRx.dispensed)} sub={`${bn(todayUnits)} ইউনিট`} />
        <Kpi
          icon="alert"
          label="অ্যান্টিবায়োটিক হার"
          value={`${bn(abxAvg)}%`}
          sub={todayRx.abxRate == null ? 'গত ১৪ দিন' : `আজ ${bn(todayRx.abxRate)}% · গত ১৪ দিন`}
        />
        <Kpi icon="sms" label="অভিযোগ (খোলা)" value={bn(openComplaints)} sub={`সন্দেহজনক ঘটনা ${bn(flags.length)}টি`} alert={openComplaints > 0} />
      </div>

      {/* Theft suspicion */}
      <section className="card p-0">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <span className="rounded-lg bg-red-100 p-1.5 text-red-700">
              <Icon name="alert" />
            </span>
            চুরির সন্দেহ
            <span className="rounded-full bg-red-100 px-2 text-sm font-semibold text-red-700">{bn(flags.length)}</span>
          </h2>
          <span className="hidden text-sm text-slate-500 sm:block">সংকেত মাত্র — যাচাই করে ব্যবস্থা নিন</span>
        </div>
        {flags.length === 0 ? (
          <p className="px-5 py-6 text-slate-500">কোনো সন্দেহজনক ঘটনা নেই।</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {flags.map((f) => (
              <li key={f.id} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-start sm:gap-4">
                <span
                  className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    f.severity === 'high' ? 'bg-red-600 text-white' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  <Icon name="alert" className="h-3.5 w-3.5" />
                  {f.severity === 'high' ? 'উচ্চ' : 'মাঝারি'} · {FLAG_LABEL_BN[f.kind]}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900">{f.subject}</div>
                  <div className="text-slate-700">{f.reason}</div>
                  <div className="mt-0.5 text-sm text-slate-500">
                    {f.facility}
                    {f.person && ` · ${f.person}`} · {fmtDateTime(f.at)}
                  </div>
                </div>
                {f.prescription_id && (
                  <Link href={`/pharmacy/rx/${f.prescription_id}`} className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
                    বিস্তারিত →
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <VolumeChart data={series} />
        <AbxChart data={series} average={abxAvg} />
      </div>

      {/* Low stock */}
      <section className="card p-0">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Icon name="box" className="h-5 w-5 text-brand-600" />
            কম স্টক
            <span className="rounded-full bg-slate-100 px-2 text-sm text-slate-600">{bn(low.length)}</span>
          </h2>
          <Link href="/pharmacy/stock" className="text-sm font-semibold text-brand-700 hover:underline">
            সব স্টক →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-sm text-slate-600">
              <tr>
                <th className="px-5 py-2.5 font-medium">ওষুধ</th>
                <th className="px-5 py-2.5 font-medium">হাসপাতাল</th>
                <th className="px-5 py-2.5 text-right font-medium">আছে</th>
                <th className="hidden px-5 py-2.5 text-right font-medium sm:table-cell">ন্যূনতম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {low.slice(0, 15).map(({ s, m }) => (
                <tr key={`${s.facility_id}|${s.medicine_id}`}>
                  <td className="px-5 py-2.5">
                    <span className="font-semibold text-slate-900">{m.brand_name ?? m.generic_name}</span>{' '}
                    <span className="text-sm text-slate-500">{m.strength}</span>
                  </td>
                  <td className="px-5 py-2.5 text-sm text-slate-600">{fac.get(s.facility_id)}</td>
                  <td className={`px-5 py-2.5 text-right font-bold ${s.quantity === 0 ? 'text-red-700' : 'text-red-600'}`}>
                    {s.quantity === 0 ? 'শেষ' : bn(s.quantity)}
                  </td>
                  <td className="hidden px-5 py-2.5 text-right text-sm text-slate-500 sm:table-cell">{bn(lowStockThreshold(m.form))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
