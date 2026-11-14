/**
 * FHIR R4 export of prescriptions (MedicationRequest) and dispensing (MedicationDispense).
 *
 * TODO(interop): Align profiles, identifier systems and code systems with the Bangladesh DGHS
 * "BD Core FHIR IG" (Patient Health ID NamingSystem, BMDC practitioner identifiers, DGDA medicine
 * codes, facility registry IDs). The URIs below are clearly-marked placeholders until then.
 *
 * Mapping notes:
 * - One Setu prescription → one MedicationRequest per item, tied together with `groupIdentifier`
 *   (FHIR's standard way to represent a multi-line prescription).
 * - Patient is referenced by Health ID (`Patient/{health_id}` + identifier), as requested.
 * - Setu status → MedicationRequest.status: active→active, dispensed→completed, expired→stopped.
 */
import type { Dispense, User } from './types';
import type { ItemWithMedicine, PrescriptionDetail } from './db/prescriptions';
import { env } from './env';
import { UNIT_FORMS } from './quantity';

// --- Placeholder systems (replace with BD Core IG NamingSystems) ---
const SYS = {
  healthId: 'urn:bd:dghs:health-id', // TODO BD Core IG: Health ID NamingSystem
  bmdc: 'urn:bd:bmdc:registration', // TODO BD Core IG: BMDC NamingSystem
  medicine: `${env.appUrl}/fhir/CodeSystem/setu-medicine`, // TODO: DGDA product codes
  rxGroup: `${env.appUrl}/fhir/NamingSystem/prescription`,
  rxCode: `${env.appUrl}/fhir/NamingSystem/prescription-code`,
  facility: `${env.appUrl}/fhir/NamingSystem/facility`, // TODO: DGHS facility registry
};
const UCUM = 'http://unitsofmeasure.org';

const STATUS: Record<PrescriptionDetail['status'], string> = { active: 'active', dispensed: 'completed', expired: 'stopped' };

function medicationConcept(i: Pick<ItemWithMedicine, 'medicine'>) {
  const m = i.medicine;
  const display = [m.brand_name ?? m.generic_name, m.strength, m.form].filter(Boolean).join(' ');
  return {
    coding: [{ system: SYS.medicine, code: m.id, display }],
    text: `${display} (${m.generic_name})`,
  };
}

function unitFor(form: string | null) {
  // 1 = UCUM "unity" (count of tablets/capsules/sachets); other forms are dispensed per pack.
  return form && !UNIT_FORMS.has(form) ? { unit: 'pack', system: UCUM, code: '{pack}' } : { unit: form ?? 'unit', system: UCUM, code: '1' };
}

/** Per-intake amount: tablets/capsules/sachets as a count; syrup "spoons" as 5 mL; anything else as doses. */
function doseQuantity(dose: number, form: string | null) {
  if (form && UNIT_FORMS.has(form)) return { value: dose, unit: form, system: UCUM, code: '1' };
  if (form === 'syrup') return { value: dose * 5, unit: 'mL', system: UCUM, code: 'mL' };
  return { value: dose, unit: 'dose', system: UCUM, code: '1' };
}

function patientRef(rx: PrescriptionDetail) {
  return {
    reference: `Patient/${rx.patient.health_id}`,
    identifier: { system: SYS.healthId, value: rx.patient.health_id },
  };
}

export function toMedicationRequest(rx: PrescriptionDetail, item: ItemWithMedicine) {
  const u = unitFor(item.medicine.form);
  const timingText = `${item.dose} × ${item.frequency_per_day}/day × ${item.duration_days} days`;
  return {
    resourceType: 'MedicationRequest',
    id: item.id,
    meta: { lastUpdated: rx.dispensed_at ?? rx.created_at },
    identifier: [{ system: SYS.rxCode, value: rx.code }],
    groupIdentifier: { system: SYS.rxGroup, value: rx.id },
    status: STATUS[rx.status],
    intent: 'order',
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/medicationrequest-category',
            code: 'outpatient',
            display: 'Outpatient',
          },
        ],
      },
    ],
    medicationCodeableConcept: medicationConcept(item),
    subject: patientRef(rx),
    authoredOn: rx.created_at,
    requester: {
      reference: `Practitioner/${rx.doctor.id}`,
      display: rx.doctor.name,
      ...(rx.doctor.bmdc_reg_no ? { identifier: { system: SYS.bmdc, value: rx.doctor.bmdc_reg_no } } : {}),
    },
    dosageInstruction: [
      {
        text: item.instructions ? `${timingText}; ${item.instructions}` : timingText,
        ...(item.instructions ? { patientInstruction: item.instructions } : {}),
        timing: {
          repeat: {
            boundsDuration: { value: item.duration_days, unit: 'd', system: UCUM, code: 'd' },
            frequency: item.frequency_per_day,
            period: 1,
            periodUnit: 'd',
          },
        },
        doseAndRate: [{ doseQuantity: doseQuantity(Number(item.dose), item.medicine.form) }],
      },
    ],
    dispenseRequest: {
      validityPeriod: { start: rx.created_at, end: rx.expires_at },
      numberOfRepeatsAllowed: 0, // single use
      quantity: { value: item.quantity, ...u },
      performer: { identifier: { system: SYS.facility, value: rx.facility.id }, display: rx.facility.name },
    },
  };
}

export function toMedicationDispense(
  rx: PrescriptionDetail,
  d: Dispense,
  pharmacist: Pick<User, 'id' | 'name'> | null,
  facilityName: string,
) {
  const item = rx.items.find((i) => i.medicine_id === d.medicine_id);
  const med = item ?? { medicine: { id: d.medicine_id, brand_name: null, generic_name: 'Unknown', strength: null, form: null, is_antibiotic: false } };
  return {
    resourceType: 'MedicationDispense',
    id: d.id,
    status: 'completed',
    medicationCodeableConcept: medicationConcept(med as ItemWithMedicine),
    subject: patientRef(rx),
    performer: pharmacist ? [{ actor: { reference: `Practitioner/${pharmacist.id}`, display: pharmacist.name } }] : [],
    location: { identifier: { system: SYS.facility, value: d.facility_id }, display: facilityName },
    authorizingPrescription: item ? [{ reference: `MedicationRequest/${item.id}` }] : [],
    type: {
      coding: [
        {
          system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
          code: item && d.quantity_given < item.quantity ? 'PF' : 'FF',
          display: item && d.quantity_given < item.quantity ? 'Partial Fill' : 'First Fill',
        },
      ],
    },
    quantity: { value: d.quantity_given, ...unitFor(med.medicine.form) },
    whenHandedOver: d.given_at,
  };
}

export function bundle(resources: { resourceType: string; id: string }[]) {
  return {
    resourceType: 'Bundle',
    type: 'collection',
    timestamp: new Date().toISOString(),
    total: resources.length,
    entry: resources.map((r) => ({ fullUrl: `${env.appUrl}/api/fhir/${r.resourceType}/${r.id}`, resource: r })),
  };
}

export function operationOutcome(code: 'not-found' | 'security' | 'invalid', text: string) {
  return {
    resourceType: 'OperationOutcome',
    issue: [{ severity: 'error', code: code === 'security' ? 'security' : code === 'invalid' ? 'invalid' : 'not-found', diagnostics: text }],
  };
}
