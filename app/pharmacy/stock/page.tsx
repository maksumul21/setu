import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { getFacility, listFacilities, listStock } from '@/lib/db';
import { lowStockThreshold } from '@/lib/quantity';
import StockTable from './StockTable';

export const metadata: Metadata = { title: 'স্টক' };
export const dynamic = 'force-dynamic';

export default async function StockPage({ searchParams }: { searchParams: { facility?: string } }) {
  const s = await requireRole('pharmacist', 'admin');
  // Pharmacists see their own facility; admin can switch between facilities.
  const facilities = s.role === 'admin' ? await listFacilities() : [];
  const facilityId = s.role === 'admin' ? searchParams.facility ?? facilities[0]?.id : s.facility_id;
  const facility = await getFacility(facilityId ?? null);
  if (!facility) return <div className="page card">কোনো ফার্মেসি নির্ধারিত নেই।</div>;

  const rows = (await listStock(facility.id)).map((r) => ({
    medicine_id: r.medicine_id,
    name: r.medicine.brand_name ?? r.medicine.generic_name,
    strength: r.medicine.strength ?? '',
    generic: r.medicine.generic_name,
    form: r.medicine.form ?? '',
    is_antibiotic: r.medicine.is_antibiotic,
    quantity: r.quantity,
    threshold: lowStockThreshold(r.medicine.form),
    updated_at: r.updated_at,
  }));

  return (
    <div className="page flex flex-col gap-5">
      <div>
        <h1 className="h1">স্টক</h1>
        <p className="mt-1 text-slate-600">{facility.name}</p>
      </div>
      {s.role === 'admin' && (
        <div className="flex flex-wrap gap-2">
          {facilities.map((f) => (
            <Link
              key={f.id}
              href={`/pharmacy/stock?facility=${f.id}`}
              className={f.id === facility.id ? 'btn-primary min-h-[40px] text-sm' : 'btn-secondary min-h-[40px] text-sm'}
            >
              {f.name}
            </Link>
          ))}
        </div>
      )}
      <StockTable rows={rows} canReceive={s.role === 'pharmacist'} />
    </div>
  );
}
