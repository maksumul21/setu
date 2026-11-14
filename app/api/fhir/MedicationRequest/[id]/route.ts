/**
 * GET /api/fhir/MedicationRequest/{id}  → FHIR R4 JSON
 *   {id} = a prescription id → Bundle (collection) of one MedicationRequest per item (same groupIdentifier)
 *   {id} = a prescription item id → that single MedicationRequest
 * Profiles should be aligned with the Bangladesh DGHS "BD Core FHIR IG" (see lib/fhir.ts).
 */
import { getPrescriptionDetail, prescriptionIdFor } from '@/lib/db';
import { bundle, operationOutcome, toMedicationRequest } from '@/lib/fhir';
import { fhirAuthorized, fhirJson } from '@/lib/fhir-auth';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const denied = await fhirAuthorized(req);
  if (denied) return denied;
  if (!UUID.test(params.id)) return fhirJson(operationOutcome('invalid', 'Invalid id'), 400);

  const rx = await getPrescriptionDetail(params.id);
  if (rx) return fhirJson(bundle(rx.items.map((i) => toMedicationRequest(rx, i))));

  const rxId = await prescriptionIdFor('item', params.id);
  const parent = rxId ? await getPrescriptionDetail(rxId) : null;
  const item = parent?.items.find((i) => i.id === params.id);
  if (!parent || !item) return fhirJson(operationOutcome('not-found', `MedicationRequest/${params.id} not found`), 404);
  return fhirJson(toMedicationRequest(parent, item));
}
