/** sms_log persistence. Sending logic lives in lib/sms.ts. */
import 'server-only';
import type { Complaint, SmsLog } from '../types';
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

/** Recent SMS, optionally for one phone, oldest first (for the demo phone chat view). */
export async function listRecentSms(phone: string | null, limit = 50): Promise<SmsLog[]> {
  if (isLocal()) {
    const rows = localDb().sms_log.filter((s) => !phone || s.patient_phone === phone);
    return rows.sort((a, b) => a.sent_at.localeCompare(b.sent_at)).slice(-limit);
  }
  let q = supabaseAdmin().from('sms_log').select('*').order('sent_at', { ascending: false }).limit(limit);
  if (phone) q = q.eq('patient_phone', phone);
  return (must(await q) as SmsLog[]).reverse();
}

/** Phones that received SMS most recently (demo phone's number picker). */
export async function listRecentSmsPhones(limit = 15): Promise<{ phone: string; last_at: string }[]> {
  const rows = isLocal()
    ? [...localDb().sms_log].sort((a, b) => b.sent_at.localeCompare(a.sent_at)).slice(0, 300)
    : (must(await supabaseAdmin().from('sms_log').select('patient_phone, sent_at').order('sent_at', { ascending: false }).limit(300)) as SmsLog[]);
  const seen = new Map<string, string>();
  for (const r of rows) if (!seen.has(r.patient_phone)) seen.set(r.patient_phone, r.sent_at);
  return [...seen].slice(0, limit).map(([phone, last_at]) => ({ phone, last_at }));
}

/**
 * Record a patient's reply. The reply attaches to `smsId` if given (demo phone), otherwise to the
 * latest receipt sent to that phone (real inbound SMS has no thread id).
 * Reply "0" = "I did not get the medicine" → flag the receipt and open a complaint.
 */
export async function recordReply(input: { phone: string; text: string; smsId?: string }): Promise<{
  sms: SmsLog | null;
  complaint: Complaint | null;
}> {
  const text = input.text.trim().slice(0, 160);
  const isComplaint = /^[0০]$/.test(text); // accept ASCII 0 and Bangla ০
  const now = nowIso();

  // Find the receipt being answered.
  let target: SmsLog | null;
  if (isLocal()) {
    const rows = localDb().sms_log;
    target = input.smsId
      ? rows.find((s) => s.id === input.smsId && s.patient_phone === input.phone) ?? null
      : rows.filter((s) => s.patient_phone === input.phone && s.type === 'receipt').sort((a, b) => b.sent_at.localeCompare(a.sent_at))[0] ?? null;
  } else {
    let q = supabaseAdmin().from('sms_log').select('*').eq('patient_phone', input.phone);
    q = input.smsId ? q.eq('id', input.smsId) : q.eq('type', 'receipt').order('sent_at', { ascending: false }).limit(1);
    target = ((must(await q) as SmsLog[])[0] ?? null);
  }
  if (!target) return { sms: null, complaint: null };

  const patch = { reply: text, replied_at: now, flagged: target.flagged || (isComplaint && target.type === 'receipt') };
  let complaint: Complaint | null = null;
  const complaintRow =
    isComplaint && target.type === 'receipt'
      ? {
          prescription_id: target.related_prescription_id,
          dispense_id: target.related_dispense_id,
          sms_id: target.id,
          patient_phone: target.patient_phone,
          reason: 'রোগী জানিয়েছেন ওষুধ পাননি (SMS উত্তর "0")',
          status: 'open' as const,
        }
      : null;

  if (isLocal()) {
    Object.assign(target, patch);
    if (complaintRow && !localDb().complaints.some((c) => c.sms_id === target!.id)) {
      complaint = { id: crypto.randomUUID(), created_at: now, ...complaintRow };
      localDb().complaints.push(complaint);
    }
    persist();
    return { sms: target, complaint };
  }
  const sb = supabaseAdmin();
  const sms = must(await sb.from('sms_log').update(patch).eq('id', target.id).select('*').single()) as SmsLog;
  if (complaintRow) {
    const existing = must(await sb.from('complaints').select('id').eq('sms_id', target.id).limit(1)) as { id: string }[];
    if (existing.length === 0) complaint = must(await sb.from('complaints').insert(complaintRow).select('*').single());
  }
  return { sms, complaint };
}

/** SMS already sent for a prescription (used for the "SMS পাঠানো হয়েছে ✓" check). */
export async function listSmsForPrescription(prescriptionId: string): Promise<SmsLog[]> {
  if (isLocal()) return localDb().sms_log.filter((s) => s.related_prescription_id === prescriptionId);
  return must(await supabaseAdmin().from('sms_log').select('*').eq('related_prescription_id', prescriptionId).order('sent_at'));
}
