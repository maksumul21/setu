import type { PrescriptionStatus } from '@/lib/types';

const STYLE: Record<PrescriptionStatus, [string, string]> = {
  active: ['সক্রিয়', 'bg-brand-50 text-brand-700 ring-brand-200'],
  dispensed: ['ওষুধ দেওয়া হয়েছে', 'bg-slate-100 text-slate-700 ring-slate-200'],
  expired: ['মেয়াদ শেষ', 'bg-amber-50 text-amber-800 ring-amber-200'],
};

export default function StatusBadge({ status }: { status: PrescriptionStatus }) {
  const [label, cls] = STYLE[status];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${cls}`}>{label}</span>;
}
