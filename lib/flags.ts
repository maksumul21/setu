/**
 * Theft-suspicion rules ("চুরির সন্দেহ"). Pure functions over AnalyticsData, so they behave the
 * same on both DB drivers and are easy to test. Each flag carries a Bangla reason for the admin.
 *
 * Rules:
 *  1. reply0    — the patient replied "0" to the receipt SMS (said they did not get the medicine).
 *  2. spike     — a pharmacist's dispensed units on a day > 2× their average over the previous 14 days.
 *  3. mismatch  — for a facility + medicine: (opening + received + adjusted − dispensed) ≠ current stock,
 *                 i.e. stock went down by more (or less) than what was dispensed.
 *  4. repeatAbx — the same patient was dispensed the same antibiotic twice within 7 days.
 * These are signals for follow-up, not proof of wrongdoing.
 */
import type { AnalyticsData } from './db/analytics';
import { bdDayStart } from './time';

export type FlagKind = 'reply0' | 'spike' | 'mismatch' | 'repeatAbx';

export interface Flag {
  id: string;
  kind: FlagKind;
  severity: 'high' | 'medium';
  /** Short label of what is flagged (a dispense, a counter, a medicine at a store). */
  subject: string;
  reason: string;
  facility: string;
  person: string | null;
  at: string; // ISO time the issue relates to
  prescription_id?: string;
}

export const FLAG_LABEL_BN: Record<FlagKind, string> = {
  reply0: 'রোগী ওষুধ পাননি',
  spike: 'অস্বাভাবিক বেশি বিতরণ',
  mismatch: 'স্টকের হিসাব মেলে না',
  repeatAbx: 'একই অ্যান্টিবায়োটিক বারবার',
};

const DAY = 24 * 3600_000;
const bn = (n: number) => n.toLocaleString('bn-BD', { maximumFractionDigits: 1 });

export function computeFlags(d: AnalyticsData): Flag[] {
  const flags: Flag[] = [];
  const fac = new Map(d.facilities.map((f) => [f.id, f.name]));
  const user = new Map(d.users.map((u) => [u.id, u.name]));
  const med = new Map(d.medicines.map((m) => [m.id, m]));
  const medName = (id: string) => {
    const m = med.get(id);
    return m ? `${m.brand_name ?? m.generic_name}${m.strength ? ' ' + m.strength : ''}` : 'অজানা ওষুধ';
  };
  const dispByRx = new Map<string, typeof d.dispenses>();
  for (const x of d.dispenses) dispByRx.set(x.prescription_id, [...(dispByRx.get(x.prescription_id) ?? []), x]);

  // 1. Patient replied "0".
  for (const s of d.flaggedSms) {
    if (s.type !== 'receipt' || !s.related_prescription_id) continue;
    const ds = dispByRx.get(s.related_prescription_id) ?? [];
    const first = ds[0];
    flags.push({
      id: `reply0:${s.id}`,
      kind: 'reply0',
      severity: 'high',
      subject: ds.map((x) => `${medName(x.medicine_id)} ×${bn(x.quantity_given)}`).join(', ') || 'বিতরণ',
      reason: `রোগী (${'••••••' + s.patient_phone.slice(-4)}) SMS-এ "0" উত্তর দিয়ে জানিয়েছেন ওষুধ পাননি`,
      facility: first ? fac.get(first.facility_id) ?? '' : '',
      person: first ? user.get(first.pharmacist_id) ?? null : null,
      at: s.replied_at ?? s.sent_at,
      prescription_id: s.related_prescription_id,
    });
  }

  // 2. Counter spike: units per pharmacist per Dhaka day; check the last 7 days against the
  //    preceding 14 days (average over days that pharmacist actually worked).
  const today = bdDayStart(d.now).getTime();
  const dayIdx = (iso: string) => Math.floor((new Date(iso).getTime() - today) / DAY); // 0 = today, -1 = yesterday
  const units = new Map<string, Map<number, number>>(); // pharmacist → day → units
  for (const x of d.dispenses) {
    const i = dayIdx(x.given_at);
    if (i < -21) continue;
    const m = units.get(x.pharmacist_id) ?? new Map<number, number>();
    m.set(i, (m.get(i) ?? 0) + x.quantity_given);
    units.set(x.pharmacist_id, m);
  }
  for (const [pid, byDay] of units) {
    for (let day = 0; day >= -6; day--) {
      const val = byDay.get(day);
      if (!val) continue;
      const prev: number[] = [];
      for (let k = day - 14; k < day; k++) if (byDay.has(k)) prev.push(byDay.get(k)!);
      if (prev.length < 5) continue; // not enough history to judge
      const avg = prev.reduce((a, b) => a + b, 0) / prev.length;
      if (val > 2 * avg) {
        const facilityId = d.dispenses.find((x) => x.pharmacist_id === pid)?.facility_id ?? '';
        flags.push({
          id: `spike:${pid}:${day}`,
          kind: 'spike',
          severity: val > 3 * avg ? 'high' : 'medium',
          subject: `${user.get(pid) ?? 'ফার্মাসিস্ট'}-এর কাউন্টার`,
          reason: `সেদিন ${bn(val)} ইউনিট বিতরণ — আগের ১৪ দিনের গড় ${bn(Math.round(avg))} ইউনিটের ${bn(val / avg)} গুণ`,
          facility: fac.get(facilityId) ?? '',
          person: user.get(pid) ?? null,
          at: new Date(today + day * DAY + 12 * 3600_000).toISOString(),
        });
      }
    }
  }

  // 3. Stock reconciliation per facility × medicine.
  const expected = new Map<string, number>();
  const key = (f: string, m: string) => `${f}|${m}`;
  for (const mv of d.movements) expected.set(key(mv.facility_id, mv.medicine_id), (expected.get(key(mv.facility_id, mv.medicine_id)) ?? 0) + mv.delta);
  const dispensed = new Map<string, number>();
  for (const x of d.dispenses) dispensed.set(key(x.facility_id, x.medicine_id), (dispensed.get(key(x.facility_id, x.medicine_id)) ?? 0) + x.quantity_given);
  for (const s of d.stock) {
    const k = key(s.facility_id, s.medicine_id);
    if (!expected.has(k)) continue; // no ledger history (e.g. created outside Setu) — can't judge
    const exp = expected.get(k)! - (dispensed.get(k) ?? 0);
    const diff = exp - s.quantity;
    if (diff !== 0) {
      flags.push({
        id: `mismatch:${k}`,
        kind: 'mismatch',
        severity: diff > 0 ? 'high' : 'medium',
        subject: medName(s.medicine_id),
        reason:
          diff > 0
            ? `হিসাব অনুযায়ী থাকার কথা ${bn(exp)}, আছে ${bn(s.quantity)} — ${bn(diff)} ইউনিট বিতরণের রেকর্ড ছাড়াই কমেছে`
            : `হিসাবের চেয়ে ${bn(-diff)} ইউনিট বেশি আছে — স্টক এন্ট্রি যাচাই করুন`,
        facility: fac.get(s.facility_id) ?? '',
        person: null,
        at: s.updated_at,
      });
    }
  }

  // 4. Same patient, same antibiotic generic, dispensed twice within 7 days.
  const abxGiven = new Map<string, { at: number; rx: string; facility: string; pharmacist: string }[]>();
  for (const x of d.dispenses) {
    const m = med.get(x.medicine_id);
    const patient = d.rxPatient.get(x.prescription_id);
    if (!m?.is_antibiotic || !patient || x.quantity_given === 0) continue;
    const k = `${patient}|${m.generic_name}`;
    abxGiven.set(k, [...(abxGiven.get(k) ?? []), { at: new Date(x.given_at).getTime(), rx: x.prescription_id, facility: x.facility_id, pharmacist: x.pharmacist_id }]);
  }
  for (const [k, list] of abxGiven) {
    const sorted = list.sort((a, b) => a.at - b.at);
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i].at - sorted[i - 1].at;
      if (sorted[i].rx !== sorted[i - 1].rx && gap < 7 * DAY) {
        const generic = k.split('|')[1];
        const sameFacility = sorted[i].facility === sorted[i - 1].facility;
        flags.push({
          id: `repeatAbx:${k}:${i}`,
          kind: 'repeatAbx',
          severity: 'medium',
          subject: generic,
          reason: `একই রোগী ${bn(Math.max(1, Math.round(gap / DAY)))} দিনের ব্যবধানে আবার ${generic} পেয়েছেন${
            sameFacility ? '' : ` (আগে ${fac.get(sorted[i - 1].facility) ?? 'অন্য হাসপাতাল'} থেকে)`
          }`,
          facility: fac.get(sorted[i].facility) ?? '',
          person: user.get(sorted[i].pharmacist) ?? null,
          at: new Date(sorted[i].at).toISOString(),
          prescription_id: sorted[i].rx,
        });
      }
    }
  }

  // Newest and most severe first.
  return flags.sort((a, b) => (a.severity === b.severity ? b.at.localeCompare(a.at) : a.severity === 'high' ? -1 : 1));
}
