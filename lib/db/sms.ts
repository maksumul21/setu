/** sms_log persistence. Sending logic lives in lib/sms.ts. */
import 'server-only';
import type { SmsLog } from '../types';
import { isLocal, localDb, must, nowIso, persist, supabaseAdmin } from './core';

export type NewSms = Pick<SmsLog, 'patient_phone' | 'type' | 'body'> &
  Partial<Pick<SmsLog, 'related_dispense_id' | 'related_prescription_id'>>;

export async function insertSms(input: NewSms): Promise<SmsLog> {
  const row = {
    patient_phone: input.patient_phone,
    type: input.type,
    body: input.body,
    related_dispense_id: input.related_dispense_id ?? null,
    related_prescription_id: input.related_prescription_id ?? null,
  };
  if (isLocal()) {
    const sms: SmsLog = { id: crypto.randomUUID(), sent_at: nowIso(), reply: null, replied_at: null, flagged: false, ...row };
    localDb().sms_log.push(sms);
    persist();
    return sms;
  }
  return must(await supabaseAdmin().from('sms_log').insert(row).select('*').single());
}

/** SMS already sent for a prescription (used for the "SMS পাঠানো হয়েছে ✓" check). */
export async function listSmsForPrescription(prescriptionId: string): Promise<SmsLog[]> {
  if (isLocal()) return localDb().sms_log.filter((s) => s.related_prescription_id === prescriptionId);
  return must(await supabaseAdmin().from('sms_log').select('*').eq('related_prescription_id', prescriptionId).order('sent_at'));
}
