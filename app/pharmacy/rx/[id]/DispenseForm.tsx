'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { AntibioticTag } from '@/components/MedicineAutocomplete';
import { bn } from '@/lib/time';

export interface DispenseLine {
  medicine_id: string;
  name: string;
  generic: string;
  is_antibiotic: boolean;
  unit: string;
  prescribed: number;
  schedule: string;
  stock: number;
}

/** Per-medicine checkbox + quantity (partial allowed, capped by prescription and stock). */
export default function DispenseForm({ prescriptionId, lines, canDispense }: { prescriptionId: string; lines: DispenseLine[]; canDispense: boolean }) {
  const [state, setState] = useState(() =>
    Object.fromEntries(
      lines.map((l) => {
        const q = Math.min(l.prescribed, l.stock);
        return [l.medicine_id, { checked: q > 0, qty: String(q) }];
      }),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ sms: boolean } | null>(null);

  const set = (id: string, patch: Partial<{ checked: boolean; qty: string }>) => setState((s) => ({ ...s, [id]: { ...s[id], ...patch } }));

  const problems = lines
    .map((l) => {
      const st = state[l.medicine_id];
      if (!st.checked) return null;
      const q = Number(st.qty);
      if (!Number.isInteger(q) || q <= 0) return `${l.name}: পরিমাণ লিখুন`;
      if (q > l.prescribed) return `${l.name}: প্রেসক্রিপশনের (${bn(l.prescribed)}) চেয়ে বেশি`;
      if (q > l.stock) return `${l.name}: স্টকে আছে মাত্র ${bn(l.stock)}`;
      return null;
    })
    .filter(Boolean) as string[];
  const anyChecked = lines.some((l) => state[l.medicine_id].checked);

  async function submit() {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/pharmacy/dispense', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        prescription_id: prescriptionId,
        items: lines.map((l) => ({
          medicine_id: l.medicine_id,
          quantity_given: state[l.medicine_id].checked ? Number(state[l.medicine_id].qty) : 0,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? 'ব্যর্থ হয়েছে');
    setDone({ sms: Boolean(data.sms_delivered) });
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <div className="card flex flex-col items-center gap-2 border-green-200 bg-green-50 text-center">
          <Icon name="check" className="h-10 w-10 text-green-700" />
          <div className="text-2xl font-bold text-green-800">ওষুধ দেওয়া হয়েছে</div>
          <div className="text-green-800">
            {done.sms ? 'রোগীকে রসিদ SMS পাঠানো হয়েছে ✓' : 'রসিদ SMS পাঠানো যায়নি'} · কোডটি আর ব্যবহার করা যাবে না
          </div>
        </div>
        <Link href="/pharmacy" className="btn-primary min-h-[56px] text-lg">
          পরের রোগী →
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {lines.map((l) => {
          const st = state[l.medicine_id];
          const short = l.stock < l.prescribed;
          return (
            <li key={l.medicine_id} className={`card flex flex-col gap-3 sm:flex-row sm:items-center ${st.checked ? 'border-brand-300' : ''}`}>
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-6 w-6 shrink-0 accent-brand-600"
                  checked={st.checked}
                  disabled={!canDispense || l.stock === 0}
                  onChange={(e) => set(l.medicine_id, { checked: e.target.checked })}
                />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold text-slate-900">{l.name}</span>
                    {l.is_antibiotic && <AntibioticTag />}
                  </span>
                  <span className="block text-sm text-slate-500">
                    {l.generic} · {l.schedule}
                  </span>
                  <span className={`mt-1 block text-sm font-medium ${short ? 'text-red-700' : 'text-slate-600'}`}>
                    প্রেসক্রিপশন: {bn(l.prescribed)} {l.unit} · স্টকে: {bn(l.stock)} {l.unit}
                    {l.stock === 0 ? ' — স্টক নেই' : short ? ' — স্টক কম' : ''}
                  </span>
                </span>
              </label>
              <label className="flex items-center gap-2 sm:w-40">
                <span className="text-sm text-slate-600 sm:hidden">দেওয়া হচ্ছে</span>
                <input
                  className="input text-center text-xl font-semibold"
                  inputMode="numeric"
                  aria-label={`${l.name} দেওয়া পরিমাণ`}
                  value={st.qty}
                  disabled={!canDispense || !st.checked}
                  onChange={(e) => set(l.medicine_id, { qty: e.target.value.replace(/\D/g, '') })}
                />
                <span className="text-slate-500">{l.unit}</span>
              </label>
            </li>
          );
        })}
      </ul>

      {(problems.length > 0 || error) && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
          {error ?? problems.join(' · ')}
        </div>
      )}

      {canDispense ? (
        <button className="btn-primary min-h-[60px] text-xl" disabled={busy || !anyChecked || problems.length > 0} onClick={submit}>
          <Icon name="check" className="h-7 w-7" />
          {busy ? 'সংরক্ষণ হচ্ছে…' : 'ওষুধ দেওয়া হয়েছে'}
        </button>
      ) : (
        <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-600">ওষুধ দিতে ফার্মাসিস্ট হিসেবে লগইন করুন।</p>
      )}
    </div>
  );
}
