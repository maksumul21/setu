/**
 * SMS sending. SMS_MODE=mock (default) only records the message in sms_log, where /demo/phone shows it.
 * SMS_MODE=live ALSO posts it to a Bangladeshi SMS gateway via a generic HTTP POST:
 *
 *   POST {SMS_API_URL}
 *   Authorization: Bearer {SMS_API_KEY}
 *   { "api_key", "sender_id", "to": "8801XXXXXXXXX", "message" }
 *
 * Most BD gateways (SSL Wireless, BulkSMSBD, Alpha SMS…) accept a variant of this; adapt
 * `gatewayPayload()` to your provider. Messages are kept short and plain for button phones.
 */
import 'server-only';
import { insertSms, type NewSms } from './db';
import { env } from './env';
import { shortMedName } from './match';
import type { Medicine, SmsLog } from './types';

export interface SendResult {
  sms: SmsLog;
  delivered: boolean; // true in mock mode once logged; in live mode only if the gateway accepted it
  error?: string;
}

function gatewayPayload(to: string, message: string) {
  return {
    api_key: process.env.SMS_API_KEY,
    sender_id: process.env.SMS_SENDER_ID,
    to: to.startsWith('0') ? '88' + to : to,
    message,
  };
}

export async function sendSms(input: NewSms): Promise<SendResult> {
  // Always log first: the log is our audit trail even if the gateway fails.
  const sms = await insertSms(input);
  if (env.smsMode !== 'live') return { sms, delivered: true };

  const url = process.env.SMS_API_URL;
  if (!url) return { sms, delivered: false, error: 'SMS_API_URL not set' };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.SMS_API_KEY ?? ''}` },
      body: JSON.stringify(gatewayPayload(input.patient_phone, input.body)),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { sms, delivered: false, error: `gateway HTTP ${res.status}` };
    return { sms, delivered: true };
  } catch (e) {
    return { sms, delivered: false, error: (e as Error).message };
  }
}

// ------------------------------------------------------------------ message templates

/** "Napa 500mg, Zimax 500mg +2" — keeps the SMS within ~2 segments. */
function shortList(meds: Pick<Medicine, 'brand_name' | 'generic_name' | 'strength'>[], max = 3) {
  const names = meds.slice(0, max).map(shortMedName);
  return names.join(', ') + (meds.length > max ? ` +${meds.length - max}` : '');
}

export function rxMessage(code: string, meds: Pick<Medicine, 'brand_name' | 'generic_name' | 'strength'>[]) {
  return `সেতু: আপনার প্রেসক্রিপশন — ${shortList(meds)}. কোড: ${code}. ফার্মেসিতে কোডটি দেখান। ${env.appUrl}/p/${code}`;
}

export function receiptMessage(lines: { medicine: Pick<Medicine, 'brand_name' | 'generic_name' | 'strength'>; quantity: number }[]) {
  const list = lines.map((l) => `${l.medicine.brand_name ?? l.medicine.generic_name} x${l.quantity}`).join(', ');
  return `সেতু: আপনাকে বিনামূল্যে দেওয়া হয়েছে: ${list}। না পেয়ে থাকলে 0 লিখে উত্তর দিন।`;
}
