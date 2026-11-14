import type { Metadata } from 'next';
import ComingSoon from '@/components/ComingSoon';
import { requireRole } from '@/lib/auth';

export const metadata: Metadata = { title: 'স্টক' };

export default async function StockPage() {
  await requireRole('pharmacist', 'admin');
  return <ComingSoon title="স্টক" icon="box" phase={3} />;
}
