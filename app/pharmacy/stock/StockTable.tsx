'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import MedicineAutocomplete, { AntibioticTag } from '@/components/MedicineAutocomplete';
import { FORM_LABEL_BN } from '@/lib/quantity';
import { bn, fmtDateTime } from '@/lib/time';
import type { Medicine } from '@/lib/types';

export interface StockViewRow {
  medicine_id: string;
  name: string;
  strength: string;
  generic: string;
  form: string;
  is_antibiotic: boolean;
  quantity: number;
  threshold: number;
  updated_at: string;
}

export default function StockTable({ rows, canReceive }: { rows: StockViewRow[]; canReceive: boolean }) {
  const [q, setQ] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const lowCount = rows.filter((r) => r.quantity < r.threshold).length;

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows
      .filter((r) => (!lowOnly || r.quantity < r.threshold) && (!t || `${r.name} ${r.generic}`.toLowerCase().includes(t)))
      .sort((a, b) => Number(b.quantity < b.threshold) - Number(a.quantity < a.threshold) || a.generic.localeCompare(b.generic) || a.name.localeCompare(b.name));
  }, [rows, q, lowOnly]);

  return (
    <div className="flex flex-col gap-4">
      {canReceive && <ReceiveForm />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input className="input pl-12" placeholder="ওষুধ খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ওষুধ খুঁজুন" />
        </div>
        <label className="flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4">
          <input type="checkbox" className="h-5 w-5 accent-red-600" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          <span>শুধু কম স্টক</span>
          <span className="rounded-full bg-red-100 px-2 text-sm font-semibold text-red-700">{bn(lowCount)}</span>
        </label>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left">
          <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">ওষুধ</th>
              <th className="hidden px-4 py-3 font-medium sm:table-cell">ধরন</th>
              <th className="px-4 py-3 text-right font-medium">পরিমাণ</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">হালনাগাদ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((r) => {
              const low = r.quantity < r.threshold;
              return (
                <tr key={r.medicine_id} className={low ? 'bg-red-50/60' : ''}>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900">{r.name}</span>
                      <span className="text-sm text-slate-600">{r.strength}</span>
                      {r.is_antibiotic && <AntibioticTag />}
                    </div>
                    <div className="text-sm text-slate-500">{r.generic}</div>
                  </td>
                  <td className="hidden px-4 py-2.5 text-sm text-slate-600 sm:table-cell">{FORM_LABEL_BN[r.form] ?? r.form}</td>
                  <td className={`px-4 py-2.5 text-right text-lg font-bold ${low ? 'text-red-700' : 'text-slate-900'}`}>
                    {bn(r.quantity)}
                    {low && <span className="block text-xs font-medium">কম স্টক</span>}
                  </td>
                  <td className="hidden px-4 py-2.5 text-sm text-slate-500 md:table-cell">{fmtDateTime(r.updated_at)}</td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  কিছু পাওয়া যায়নি
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ReceiveForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [med, setMed] = useState<Medicine | null>(null);
  const [qty, setQty] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!med) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch('/api/stock/receive', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ medicine_id: med.id, quantity: Number(qty) }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: data.error ?? 'ব্যর্থ' });
    setMsg({ ok: true, text: `${med.brand_name ?? med.generic_name}: ${bn(Number(qty))} যোগ হয়েছে, এখন মোট ${bn(data.stock.quantity)}` });
    setMed(null);
    setQty('');
    router.refresh();
  }

  if (!open)
    return (
      <button className="btn-primary self-start" onClick={() => setOpen(true)}>
        <Icon name="box" />
        স্টক এসেছে
      </button>
    );

  return (
    <form onSubmit={submit} className="card flex flex-col gap-3">
      <h2 className="text-lg font-semibold">স্টক এসেছে</h2>
      {med ? (
        <div className="flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3">
          <span className="font-semibold">
            {med.brand_name ?? med.generic_name} {med.strength}
          </span>
          <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => setMed(null)}>
            বদলান
          </button>
        </div>
      ) : (
        <MedicineAutocomplete onSelect={setMed} autoFocus />
      )}
      <label className="block">
        <span className="label">পরিমাণ</span>
        <input className="input" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} required />
      </label>
      {msg && <p className={`rounded-xl px-4 py-2 ${msg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>{msg.text}</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1" disabled={busy || !med || !Number(qty)}>
          {busy ? 'সংরক্ষণ হচ্ছে…' : 'যোগ করুন'}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
          বন্ধ
        </button>
      </div>
    </form>
  );
}
