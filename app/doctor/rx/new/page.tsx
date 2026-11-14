import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { getPatient, listPatientPrescriptions } from '@/lib/db';
import RxEditor from './RxEditor';

export const metadata: Metadata = { title: 'নতুন প্রেসক্রিপশন' };
export const dynamic = 'force-dynamic';

export default async function NewRxPage({ searchParams }: { searchParams: { patient?: string } }) {
  await requireRole('doctor');
  const patient = searchParams.patient ? await getPatient(searchParams.patient) : null;
  if (!patient) {
    return (
      <div className="page">
        <p className="card">
          রোগী নির্বাচন করা হয়নি।{' '}
          <Link href="/doctor" className="font-semibold text-brand-700 underline">
            রোগী খুঁজুন
          </Link>
        </p>
      </div>
    );
  }
  const history = await listPatientPrescriptions(patient.id, 10);
  return <RxEditor patient={patient} history={history} />;
}
