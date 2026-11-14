import type { Metadata } from 'next';
import ComingSoon from '@/components/ComingSoon';
import { requireRole } from '@/lib/auth';

export const metadata: Metadata = { title: 'ফার্মেসি' };

export default async function PharmacyHome() {
  const s = await requireRole('pharmacist', 'admin');
  return (
    <ComingSoon title="প্রেসক্রিপশন যাচাই" icon="qr" phase={3}>
      <p className="mt-2 text-slate-600">স্বাগতম, {s.name}</p>
    </ComingSoon>
  );
}
