'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import MedicineAutocomplete, { AntibioticTag } from '@/components/MedicineAutocomplete';
import StatusBadge from '@/components/StatusBadge';
import type { PrescriptionSummary } from '@/lib/db/prescriptions';
import { defaultQuantity, FORM_LABEL_BN, unitLabelBn } from '@/lib/quantity';
import { checkSafety } from '@/lib/safety';
import { bn, fmtDate } from '@/lib/time';
import type { InputMode, Medicine, Patient } from '@/lib/types';
import AiInputs, { type AiDraftResult } from './AiInputs';

/** One editable row. Numbers are kept as strings while editing so fields can be cleared. */
export interface DraftRow {
  key: string;
  medicine: Medicine | null;
  /** Free text the AI heard/read (shown when it couldn't match a medicine). */
  query: string;
  dose: string;
  freq: string;
  days: string;
  qty: string;
  qtyEdited: boolean;
  instructions: string;
  /** 'ai' rows are drafts: the doctor must review each one before confirming. */
  source: 'manual' | 'ai';
  reviewed: boolean;
  /** Other catalogue matches the AI considered, for one-tap swapping. */
  alternatives: Medicine[];
}

const INSTRUCTION_CHIPS = ['খাবারের পরে', 'খাবারের আগে', 'রাতে ঘুমানোর আগে', 'জ্বর থাকলে'];
const SEX_BN = { male: 'পুরুষ', female: 'মহিলা', other: 'অন্যান্য' } as const;

let keySeq = 0;
export function newRow(partial: Partial<DraftRow> = {}): DraftRow {
  const row: DraftRow = {
    key: `r${++keySeq}`,
    medicine: null,
    query: '',
    dose: '1',
    freq: '2',
    days: '5',
    qty: '',
    qtyEdited: false,
    instructions: '',
    source: 'manual',
    reviewed: true,
    alternatives: [],
    ...partial,
  };
  return row.qtyEdited ? row : withAutoQty(row);
}

/** Recompute quantity = dose × times/day × days unless the doctor typed their own. */
function withAutoQty(r: DraftRow): DraftRow {
  if (r.qtyEdited) return r;
  const q = defaultQuantity(r.medicine?.form, Number(r.dose) || 0, Number(r.freq) || 0, Number(r.days) || 0);
  return { ...r, qty: String(q) };
}

export default function RxEditor({ patient, history }: { patient: Patient; history: PrescriptionSummary[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [inputMode, setInputMode] = useState<InputMode>('manual');
  const [adding, setAdding] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);

  // Any edit to a row counts as the doctor having looked at it.
  const update = (key: string, patch: Partial<DraftRow>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? withAutoQty({ ...r, reviewed: true, ...patch }) : r)));
  const remove = (key: string) => setRows((rs) => rs.filter((r) => r.key !== key));

  function addMedicine(m: Medicine) {
    setRows((rs) => [...rs, newRow({ medicine: m })]);
    setAdding(false);
  }

  /** "আবার লিখুন": copy a past prescription into the editor (useful for chronic patients). */
  function repeat(rx: PrescriptionSummary) {
    setRows(
      rx.items.map((i) =>
        newRow({
          medicine: i.medicine,
          dose: String(i.dose),
          freq: String(i.frequency_per_day),
          days: String(i.duration_days),
          instructions: i.instructions ?? '',
        }),
      ),
    );
    setInputMode('manual');
    setAdding(false);
    setHistoryOpen(false);
  }

  /** AI draft arrived: append rows (keeping anything already typed), all marked "needs review". */
  function onDraft(r: AiDraftResult) {
    setError(null);
    if (r.transcript !== undefined) setTranscript(r.transcript);
    if (r.items.length === 0) return setError('AI কোনো ওষুধ খুঁজে পায়নি — আবার বলুন বা হাতে যোগ করুন');
    const fresh = r.items.map((i) =>
      newRow({
        medicine: i.medicine,
        query: i.medicine ? '' : `${i.medicine_query}${i.strength ? ' ' + i.strength : ''}`,
        dose: String(i.dose ?? 1),
        freq: String(i.frequency_per_day ?? 1),
        days: String(i.duration_days ?? 5),
        instructions: i.instructions ?? '',
        source: 'ai',
        reviewed: false,
        alternatives: i.alternatives,
      }),
    );
    setRows((rs) => [...rs, ...fresh]);
    setInputMode(r.mode);
    setAdding(false);
  }

  async function confirm() {
    setError(null);
    if (rows.length === 0) return setError('অন্তত একটি ওষুধ যোগ করুন');
    const unmatched = rows.findIndex((r) => !r.medicine);
    if (unmatched >= 0) return setError(`সারি ${bn(unmatched + 1)}: তালিকা থেকে ওষুধ নির্বাচন করুন`);
    const unreviewed = rows.findIndex((r) => !r.reviewed);
    if (unreviewed >= 0) return setError(`সারি ${bn(unreviewed + 1)}: AI খসড়া — যাচাই করে "ঠিক আছে" চাপুন`);

    setBusy(true);
    const res = await fetch('/api/prescriptions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        patient_id: patient.id,
        input_mode: inputMode,
        items: rows.map((r) => ({
          medicine_id: r.medicine!.id,
          dose: Number(r.dose),
          frequency_per_day: Number(r.freq),
          duration_days: Number(r.days),
          quantity: Number(r.qty),
          instructions: r.instructions,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      return setError(data.error ?? 'সংরক্ষণ ব্যর্থ');
    }
    router.push(`/doctor/rx/${data.id}`);
  }

  // Rule-based safety checks on every change (non-blocking warnings).
  const warnings = useMemo(() => checkSafety(rows.flatMap((r) => (r.medicine ? [r.medicine] : []))), [rows]);
  const pendingReview = rows.filter((r) => !r.reviewed).length;

  return (
    <div className="page grid gap-6 pb-32 lg:grid-cols-3 lg:pb-8">
      <div className="flex flex-col gap-5 lg:col-span-2">
        {/* Patient header */}
        <div className="card flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-brand-50 p-3 text-brand-700">
            <Icon name="user" className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1 basis-48">
            <div className="text-xl font-bold text-slate-900">{patient.name}</div>
            <div className="text-sm text-slate-500">
              {patient.health_id} · {patient.phone}
              {patient.age != null && ` · ${bn(patient.age)} বছর`}
              {patient.sex && ` · ${SEX_BN[patient.sex]}`}
            </div>
          </div>
          <button className="btn-secondary min-h-[40px] w-full sm:w-auto lg:hidden" onClick={() => setHistoryOpen(true)}>
            আগের প্রেসক্রিপশন ({bn(history.length)})
          </button>
        </div>

        {/* Input methods: voice / photo / typed dictation produce an AI DRAFT; manual add below. */}
        <AiInputs onDraft={onDraft} disabled={busy} />

        {transcript !== null && (
          <details className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700" open>
            <summary className="cursor-pointer font-medium">AI যা শুনেছে</summary>
            <p className="mt-2 whitespace-pre-wrap">{transcript || '—'}</p>
          </details>
        )}

        {pendingReview > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-brand-900" role="status">
            <Icon name="shield" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>
              <strong>AI খসড়া</strong> — প্রতিটি সারি মিলিয়ে দেখুন। {bn(pendingReview)}টি সারি যাচাই বাকি।
            </span>
          </div>
        )}

        {/* Safety warnings (rule-based, non-blocking) */}
        {warnings.length > 0 && (
          <ul className="flex flex-col gap-2" aria-label="নিরাপত্তা সতর্কতা">
            {warnings.map((w) => (
              <li
                key={w.id}
                className={`flex items-start gap-2 rounded-xl border px-4 py-3 ${
                  w.level === 'warning' ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-sky-200 bg-sky-50 text-sky-900'
                }`}
              >
                <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
                <span>
                  <span className="font-semibold">{w.title}</span>
                  {w.detail && <span className="block text-sm">{w.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}

        {/* Medicine rows */}
        <section className="flex flex-col gap-3" aria-label="ওষুধের তালিকা">
          {rows.length === 0 && !adding && <p className="card text-slate-500">এখনো কোনো ওষুধ যোগ করা হয়নি।</p>}
          {rows.map((r, idx) => (
            <RowEditor key={r.key} index={idx} row={r} onChange={(p) => update(r.key, p)} onRemove={() => remove(r.key)} />
          ))}
          {adding && (
            <div className="card border-dashed">
              <label className="label">নতুন ওষুধ</label>
              <MedicineAutocomplete onSelect={addMedicine} autoFocus={rows.length > 0} />
            </div>
          )}
          {!adding && (
            <button className="btn-ghost self-start" onClick={() => setAdding(true)}>
              <Icon name="plus" />
              আরেকটি ওষুধ
            </button>
          )}
        </section>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
            {error}
          </div>
        )}

        {/* Confirm: sticky on mobile */}
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 p-4 backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          <div className="mx-auto max-w-5xl">
            <button
              className="btn-primary w-full min-h-[56px] text-lg"
              onClick={confirm}
              disabled={busy || rows.length === 0 || pendingReview > 0}
            >
              <Icon name="check" className="h-6 w-6" />
              {busy ? 'পাঠানো হচ্ছে…' : 'নিশ্চিত করুন ও পাঠান'}
            </button>
            <p className="mt-2 text-center text-xs text-slate-500">
              {pendingReview > 0
                ? `আগে ${bn(pendingReview)}টি AI সারি যাচাই করুন`
                : 'নিশ্চিত করলে রোগীর মোবাইলে কোডসহ SMS যাবে'}
            </p>
          </div>
        </div>
      </div>

      {/* History: side panel on desktop, bottom sheet on mobile */}
      <aside className="hidden lg:block">
        <HistoryPanel history={history} onRepeat={repeat} />
      </aside>
      {historyOpen && (
        <div className="fixed inset-0 z-40 flex items-end bg-slate-900/40 lg:hidden" onClick={() => setHistoryOpen(false)}>
          <div
            className="max-h-[80vh] w-full overflow-auto rounded-t-3xl bg-white p-5"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="আগের প্রেসক্রিপশন"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-slate-300" />
            <HistoryPanel history={history} onRepeat={repeat} />
            <button className="btn-secondary mt-4 w-full" onClick={() => setHistoryOpen(false)}>
              বন্ধ করুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function NumField({ label, value, onChange, suffix }: { label: string; value: string; onChange: (v: string) => void; suffix?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <input
          className="input pr-10 text-center text-lg font-semibold"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))}
        />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">{suffix}</span>}
      </div>
    </label>
  );
}

function RowEditor({
  index,
  row,
  onChange,
  onRemove,
}: {
  index: number;
  row: DraftRow;
  onChange: (p: Partial<DraftRow>) => void;
  onRemove: () => void;
}) {
  const [changing, setChanging] = useState(!row.medicine);
  const m = row.medicine;
  return (
    <div
      className={`card flex flex-col gap-4 ${
        !m ? 'border-amber-300' : !row.reviewed ? 'border-brand-300 ring-2 ring-brand-100' : ''
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">
          {bn(index + 1)}
        </span>
        <div className="min-w-0 flex-1">
          {m && !changing ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-lg font-bold text-slate-900">{m.brand_name ?? m.generic_name}</span>
              <span className="text-slate-600">{m.strength}</span>
              {m.is_antibiotic && <AntibioticTag />}
              {row.source === 'ai' && (
                <span className="rounded-md bg-brand-100 px-1.5 py-0.5 text-xs font-semibold text-brand-800">
                  AI {row.reviewed ? '· যাচাইকৃত' : '· খসড়া'}
                </span>
              )}
              <span className="w-full text-sm text-slate-500">
                {m.generic_name} · {FORM_LABEL_BN[m.form ?? ''] ?? m.form}
              </span>
              {!row.reviewed && row.alternatives.length > 0 && (
                <span className="flex w-full flex-wrap items-center gap-1.5 pt-1 text-sm">
                  <span className="text-slate-500">অন্য মিল:</span>
                  {row.alternatives.map((alt) => (
                    <button
                      key={alt.id}
                      type="button"
                      className="rounded-full border border-slate-200 px-2.5 py-1 text-slate-700 hover:bg-slate-50"
                      onClick={() => onChange({ medicine: alt, alternatives: [] })}
                    >
                      {alt.brand_name ?? alt.generic_name} {alt.strength}
                    </button>
                  ))}
                </span>
              )}
            </div>
          ) : (
            <>
              {row.query && <p className="mb-2 text-sm text-amber-800">শোনা/পড়া গেছে: “{row.query}” — তালিকা থেকে মিলিয়ে নিন</p>}
              <MedicineAutocomplete
                initialQuery={row.query}
                onSelect={(med) => {
                  onChange({ medicine: med });
                  setChanging(false);
                }}
              />
            </>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {m && !changing && !row.reviewed && (
            <button className="btn-primary min-h-[40px] px-3 text-sm" onClick={() => onChange({ reviewed: true })}>
              <Icon name="check" />
              ঠিক আছে
            </button>
          )}
          {m && !changing && (
            <button className="btn-ghost min-h-[40px] px-3 text-sm" onClick={() => setChanging(true)}>
              বদলান
            </button>
          )}
          <button className="btn-ghost min-h-[40px] px-3 text-sm text-red-700 hover:bg-red-50" onClick={onRemove} aria-label="ওষুধ বাদ দিন">
            ✕
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <NumField label="ডোজ" value={row.dose} onChange={(v) => onChange({ dose: v })} suffix={m?.form === 'syrup' ? 'চামচ' : 'টি'} />
        <NumField label="দিনে কতবার" value={row.freq} onChange={(v) => onChange({ freq: v })} suffix="বার" />
        <NumField label="কতদিন" value={row.days} onChange={(v) => onChange({ days: v })} suffix="দিন" />
        <NumField
          label="মোট পরিমাণ"
          value={row.qty}
          onChange={(v) => onChange({ qty: v, qtyEdited: true })}
          suffix={unitLabelBn(m?.form)}
        />
      </div>

      <div>
        <label className="label">নির্দেশনা</label>
        <input className="input" value={row.instructions} onChange={(e) => onChange({ instructions: e.target.value })} placeholder="যেমন: খাবারের পরে" />
        <div className="mt-2 flex flex-wrap gap-2">
          {INSTRUCTION_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onChange({ instructions: c })}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                row.instructions === c ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function HistoryPanel({ history, onRepeat }: { history: PrescriptionSummary[]; onRepeat: (rx: PrescriptionSummary) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">আগের প্রেসক্রিপশন</h2>
      {history.length === 0 && <p className="text-slate-500">কোনো আগের প্রেসক্রিপশন নেই।</p>}
      {history.map((rx) => (
        <div key={rx.id} className="rounded-xl border border-slate-200 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-700">{fmtDate(rx.created_at)}</span>
            <StatusBadge status={rx.status} />
          </div>
          <ul className="space-y-1 text-sm">
            {rx.items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-1">
                <span className="font-medium text-slate-900">
                  {i.medicine.brand_name ?? i.medicine.generic_name} {i.medicine.strength}
                </span>
                {i.medicine.is_antibiotic && <AntibioticTag />}
                <span className="w-full text-slate-500">
                  দিনে {bn(i.frequency_per_day)} বার × {bn(i.duration_days)} দিন
                </span>
              </li>
            ))}
          </ul>
          <button className="btn-ghost mt-2 min-h-[36px] w-full text-sm text-brand-700" onClick={() => onRepeat(rx)}>
            আবার লিখুন
          </button>
        </div>
      ))}
    </div>
  );
}
