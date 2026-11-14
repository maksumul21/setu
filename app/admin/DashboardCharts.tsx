'use client';

import { useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';

export interface DayPoint {
  label: string; // e.g. "১৪ নভে"
  prescriptions: number;
  dispensed: number;
  abxRate: number | null; // % of that day's prescriptions with ≥1 antibiotic
}

// Validated with the dataviz palette checker (light, #ffffff): all checks pass.
const SERIES_1 = '#13a08f'; // prescriptions (brand teal, step 500)
const SERIES_2 = '#eb6834'; // dispensed
const GRID = '#e2e8f0';
const AXIS_TEXT = '#64748b';
const SURFACE = '#ffffff';

const bn = (n: number, d = 0) => n.toLocaleString('bn-BD', { maximumFractionDigits: d });

const axisProps = {
  tick: { fill: AXIS_TEXT, fontSize: 12 },
  axisLine: { stroke: GRID },
  tickLine: false,
} as const;

/** Bangla tooltip; values in text colors, identity from the colored swatch. */
function TipBox({ active, payload, label, unit }: TooltipContentProps<number, string> & { unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-md">
      <div className="mb-1 font-semibold text-slate-900">{label}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-2 text-slate-700">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
          <span>{p.name}:</span>
          <span className="font-semibold text-slate-900">
            {p.value == null ? '—' : bn(Number(p.value), unit === '%' ? 1 : 0)}
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

function LegendText(value: string) {
  return <span className="text-sm text-slate-700">{value}</span>;
}

const dot = (color: string) => ({ r: 4, fill: color, stroke: SURFACE, strokeWidth: 2 });

export function VolumeChart({ data }: { data: DayPoint[] }) {
  return (
    <ChartCard title="প্রতিদিনের প্রেসক্রিপশন" subtitle="গত ১৪ দিন · লেখা বনাম ওষুধ দেওয়া" data={data} kind="volume">
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={16} />
          <YAxis {...axisProps} allowDecimals={false} tickFormatter={(v: number) => bn(v)} width={44} />
          <Tooltip content={(p) => <TipBox {...(p as TooltipContentProps<number, string>)} />} cursor={{ stroke: '#94a3b8', strokeWidth: 1 }} />
          <Legend verticalAlign="top" align="right" iconType="circle" iconSize={8} formatter={LegendText} itemSorter={null} wrapperStyle={{ paddingBottom: 8 }} />
          <Line type="monotone" dataKey="prescriptions" name="প্রেসক্রিপশন" stroke={SERIES_1} strokeWidth={2} dot={dot(SERIES_1)} activeDot={{ ...dot(SERIES_1), r: 6 }} strokeLinecap="round" isAnimationActive={false} />
          <Line type="monotone" dataKey="dispensed" name="ওষুধ দেওয়া" stroke={SERIES_2} strokeWidth={2} dot={dot(SERIES_2)} activeDot={{ ...dot(SERIES_2), r: 6 }} strokeLinecap="round" isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function AbxChart({ data, average }: { data: DayPoint[]; average: number }) {
  const max = Math.max(50, ...data.map((d) => d.abxRate ?? 0));
  return (
    <ChartCard title="অ্যান্টিবায়োটিক হার" subtitle="যে প্রেসক্রিপশনে অন্তত একটি অ্যান্টিবায়োটিক আছে, দিনভিত্তিক %" data={data} kind="abx">
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 16, right: 16, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={16} />
          <YAxis {...axisProps} domain={[0, Math.ceil(max / 10) * 10]} tickFormatter={(v: number) => `${bn(v)}%`} width={48} />
          <Tooltip content={(p) => <TipBox {...(p as TooltipContentProps<number, string>)} unit="%" />} cursor={{ stroke: '#94a3b8', strokeWidth: 1 }} />
          <ReferenceLine
            y={average}
            stroke="#94a3b8"
            strokeWidth={1}
            label={{ value: `১৪ দিনের গড় ${bn(average, 1)}%`, position: 'insideTopRight', fill: AXIS_TEXT, fontSize: 12 }}
          />
          <Line type="monotone" dataKey="abxRate" name="অ্যান্টিবায়োটিক হার" stroke={SERIES_1} strokeWidth={2} dot={dot(SERIES_1)} activeDot={{ ...dot(SERIES_1), r: 6 }} connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** Card with a "টেবিল" toggle so every value is also available as text (accessibility). */
function ChartCard({
  title,
  subtitle,
  data,
  kind,
  children,
}: {
  title: string;
  subtitle: string;
  data: DayPoint[];
  kind: 'volume' | 'abx';
  children: React.ReactNode;
}) {
  const [table, setTable] = useState(false);
  return (
    <section className="card">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>
        <button className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50" onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? 'চার্ট' : 'টেবিল'}
        </button>
      </div>
      {table ? (
        <div className="max-h-[260px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-left text-slate-500">
              <tr>
                <th className="py-1.5 font-medium">তারিখ</th>
                {kind === 'volume' ? (
                  <>
                    <th className="py-1.5 text-right font-medium">প্রেসক্রিপশন</th>
                    <th className="py-1.5 text-right font-medium">ওষুধ দেওয়া</th>
                  </>
                ) : (
                  <th className="py-1.5 text-right font-medium">অ্যান্টিবায়োটিক হার</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((d) => (
                <tr key={d.label}>
                  <td className="py-1.5 text-slate-700">{d.label}</td>
                  {kind === 'volume' ? (
                    <>
                      <td className="py-1.5 text-right font-medium">{bn(d.prescriptions)}</td>
                      <td className="py-1.5 text-right font-medium">{bn(d.dispensed)}</td>
                    </>
                  ) : (
                    <td className="py-1.5 text-right font-medium">{d.abxRate == null ? '—' : `${bn(d.abxRate, 1)}%`}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
