/**
 * FHIR endpoints carry patient data, so they need either a staff session (doctor/pharmacist/admin)
 * or a machine token: `Authorization: Bearer <FHIR_API_TOKEN>` for system-to-system exchange.
 */
import 'server-only';
import { NextResponse } from 'next/server';
import { getSession } from './auth';
import { operationOutcome } from './fhir';

export const FHIR_HEADERS = { 'content-type': 'application/fhir+json; charset=utf-8' };

export async function fhirAuthorized(req: Request): Promise<NextResponse | null> {
  const token = process.env.FHIR_API_TOKEN;
  const auth = req.headers.get('authorization');
  if (token && token.length >= 16 && auth === `Bearer ${token}`) return null;
  if (await getSession()) return null;
  return NextResponse.json(operationOutcome('security', 'Authentication required'), { status: 401, headers: FHIR_HEADERS });
}

export const fhirJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: FHIR_HEADERS });
