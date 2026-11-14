/**
 * GET /api/fhir/MedicationDispense/{id}  → FHIR R4 JSON
 *   {id} = a prescription id → Bundle (collection) of its MedicationDispense resources
 *   {id} = a dispense id     → that single MedicationDispense
 * Profiles should be aligned with the Bangladesh DGHS "BD Core FHIR IG" (see lib/fhir.ts).
 */
import { getDispensesFor, getFacility, getPrescriptionDetail, getUser, prescriptionIdFor } from '@/lib/db';
import { bundle, operationOutcome, toMedicationDispense } from '@/lib/fhir';
import { fhirAuthorized, fhirJson } from '@/lib/fhir-auth';
import type { Dispense } from '@/lib/types';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f-]{36}$/i;

async function render(rxId: string, only?: string) {
  const rx = await getPrescriptionDetail(rxId);
  if (!rx) return null;
  const dispenses: Dispense[] = (await getDispensesFor(rx.id)).filter((d) => !only || d.id === only);
  const resources = await Promise.all(
    dispenses.map(async (d) => {
      const [pharmacist, facility] = await Promise.all([getUser(d.pharmacist_id), getFacility(d.facility_id)]);
      return toMedicationDispense(rx, d, pharmacist, facility?.name ?? '');
    }),
  );
  return resources;
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const denied = await fhirAuthorized(req);
  if (denied) return denied;
  if (!UUID.test(params.id)) return fhirJson(operationOutcome('invalid', 'Invalid id'), 400);

  const asRx = await render(params.id);
  if (asRx) return fhirJson(bundle(asRx));

  const rxId = await prescriptionIdFor('dispense', params.id);
  const one = rxId ? await render(rxId, params.id) : null;
  if (!one?.length) return fhirJson(operationOutcome('not-found', `MedicationDispense/${params.id} not found`), 404);
  return fhirJson(one[0]);
}
