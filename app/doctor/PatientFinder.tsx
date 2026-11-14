'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import type { Patient } from '@/lib/types';

const SEX_BN = { male: 'পুরুষ', female: 'মহিলা', other: 'অন্যান্য' } as const;
const bnNum = (n: number) => n.toLocaleString('bn-BD');

/** Patient search (debounced) + "নতুন রোগী" form. Picking a patient opens the prescription screen. */
export default function PatientFinder({ canCreate }: { canCreate: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Patient[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults(null);
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    const t = setTimeout(async () => {
      const res = await fetch(`/api/patients?q=${encodeURIComponent(term)}`);
      const data = await res.json().catch(() => ({ patients: [] }));
      if (id === reqId.current) {
        setResults(data.patients ?? []);
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const open = (p: Patient) => router.push(`/doctor/rx/new?patient=${p.id}`);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-12 text-lg"
            placeholder="Health ID বা মোবাইল নম্বর (যেমন 5678)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="রোগী খুঁজুন"
            autoFocus
          />
        </div>
        {canCreate && (
          <button className="btn-secondary" onClick={() => setShowNew((v) => !v)} aria-expanded={showNew}>
            <Icon name="plus" />
            নতুন রোগী
          </button>
        )}
      </div>

      {results !== null && (
        <div className="card p-0">
          {loading && results.length === 0 ? (
            <p className="px-4 py-3 text-slate-500">খোঁজা হচ্ছে…</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-3 text-slate-500">কোনো রোগী পাওয়া যায়নি{canCreate ? ' — নতুন রোগী যোগ করুন।' : '।'}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {results.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => open(p)}
                    disabled={!canCreate}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 disabled:cursor-default"
                  >
                    <span className="rounded-full bg-brand-50 p-2 text-brand-700">
                      <Icon name="user" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900">{p.name}</span>
                      <span className="block text-sm text-slate-500">
                        {p.health_id} · {p.phone}
                        {p.age != null && ` · ${bnNum(p.age)} বছর`}
                        {p.sex && ` · ${SEX_BN[p.sex]}`}
                      </span>
                    </span>
                    {canCreate && <span className="text-sm font-semibold text-brand-700">প্রেসক্রিপশন →</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showNew && <NewPatientForm onCreated={open} initialPhone={/^\d{11}$/.test(q.trim()) ? q.trim() : ''} />}
    </section>
  );
}

function NewPatientForm({ onCreated, initialPhone }: { onCreated: (p: Patient) => void; initialPhone: string }) {
  const [form, setForm] = useState({ name: '', phone: initialPhone, age: '', sex: '', health_id: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch('/api/patients', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? 'সংরক্ষণ ব্যর্থ');
    onCreated(data.patient);
  }

  return (
    <form onSubmit={submit} className="card grid gap-4 sm:grid-cols-2">
      <h2 className="text-lg font-semibold sm:col-span-2">নতুন রোগী</h2>
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-red-800 sm:col-span-2">
          {error}
        </div>
      )}
      <div className="sm:col-span-2">
        <label className="label" htmlFor="np-name">নাম *</label>
        <input id="np-name" className="input" value={form.name} onChange={set('name')} required autoFocus />
      </div>
      <div>
        <label className="label" htmlFor="np-phone">মোবাইল নম্বর *</label>
        <input
          id="np-phone"
          className="input"
          inputMode="tel"
          placeholder="01XXXXXXXXX"
          value={form.phone}
          onChange={set('phone')}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="np-hid">Health ID (না থাকলে খালি রাখুন)</label>
        <input id="np-hid" className="input" value={form.health_id} onChange={set('health_id')} placeholder="স্বয়ংক্রিয়ভাবে তৈরি হবে" />
      </div>
      <div>
        <label className="label" htmlFor="np-age">বয়স</label>
        <input id="np-age" className="input" inputMode="numeric" value={form.age} onChange={set('age')} />
      </div>
      <div>
        <label className="label" htmlFor="np-sex">লিঙ্গ</label>
        <select id="np-sex" className="input" value={form.sex} onChange={set('sex')}>
          <option value="">—</option>
          <option value="female">মহিলা</option>
          <option value="male">পুরুষ</option>
          <option value="other">অন্যান্য</option>
        </select>
      </div>
      <button className="btn-primary sm:col-span-2" disabled={busy}>
        {busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করে প্রেসক্রিপশন লিখুন'}
      </button>
    </form>
  );
}
