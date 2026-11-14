import type { Metadata } from 'next';
import ComingSoon from '@/components/ComingSoon';
import { requireRole } from '@/lib/auth';

export const metadata: Metadata = { title: 'ডাক্তার' };

export default async function DoctorHome() {
  const s = await requireRole('doctor', 'admin');
  return (
    <ComingSoon title="রোগী খুঁজুন" icon="stethoscope" phase={2}>
      <p className="mt-2 text-slate-600">স্বাগতম, {s.name}</p>
    </ComingSoon>
  );
}
