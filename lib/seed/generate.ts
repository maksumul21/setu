/**
 * Deterministic seed generator. The SAME dataset is used by:
 *   - the local driver (loaded automatically on first run), and
 *   - scripts/seed.ts (pushed into Supabase).
 * IDs are deterministic so demo users have stable IDs across both.
 *
 * Generates ~2 weeks of history plus four deliberately suspicious patterns:
 *   1. A patient replied "0" to a receipt SMS (complaint + flagged SMS).
 *   2. One pharmacist (Sadar Hospital counter) dispensed far above their 14-day average yesterday.
 *   3. Stock mismatch: Amoxicillin at Sadar Hospital is 300 units lower than the ledger explains.
 *   4. Same patient received the same antibiotic twice within 7 days.
 */
import type {
  Dataset,
  Dispense,
  Medicine,
  Patient,
  Prescription,
  PrescriptionItem,
  SmsLog,
  StockMovement,
  User,
} from '../types';
import { defaultQuantity, lowStockThreshold } from '../quantity';
import { MEDICINE_CATALOG } from './medicines';

// ---------------------------------------------------------------- PRNG + ids
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_IDS = {
  facilityRmch: '00000000-0000-4000-8000-000000000001',
  facilitySadar: '00000000-0000-4000-8000-000000000002',
  doctor: '00000000-0000-4000-8000-000000000101',
  doctor2: '00000000-0000-4000-8000-000000000102',
  pharmacist: '00000000-0000-4000-8000-000000000201',
  pharmacist2: '00000000-0000-4000-8000-000000000202',
  admin: '00000000-0000-4000-8000-000000000301',
} as const;

/** Demo patient used in the 2-minute demo script (phone ends with 5678). */
export const DEMO_PATIENT = { health_id: 'BD1000000001', phone: '01712345678' };

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const BD_OFFSET = 6 * HOUR; // Asia/Dhaka, no DST

/** UTC timestamp of local (Dhaka) midnight `daysAgo` days before `now`. */
function bdMidnight(now: number, daysAgo: number) {
  return Math.floor((now + BD_OFFSET) / DAY) * DAY - BD_OFFSET - daysAgo * DAY;
}

// ---------------------------------------------------------------- names
const FEATURED_PATIENTS: [string, number, 'male' | 'female'][] = [
  ['মোছাঃ রহিমা খাতুন', 34, 'female'],
  ['মোঃ আব্দুর রহমান', 52, 'male'],
  ['আব্দুল করিম', 61, 'male'],
  ['ফাতেমা বেগম', 45, 'female'],
  ['মোঃ জাহিদ হাসান', 28, 'male'],
  ['নাসিমা আক্তার', 39, 'female'],
  ['মোঃ শফিকুল ইসলাম', 47, 'male'],
  ['শাহনাজ পারভীন', 56, 'female'],
  ['রাকিব হোসেন', 19, 'male'],
  ['সুমাইয়া ইসলাম', 8, 'female'],
  ['মোঃ মিজানুর রহমান', 66, 'male'],
  ['রোকেয়া সুলতানা', 31, 'female'],
  ['তানভীর আহমেদ', 24, 'male'],
  ['মোছাঃ আছিয়া বেগম', 72, 'female'],
  ['মোঃ সাইদুর রহমান', 41, 'male'],
  ['জান্নাতুল ফেরদৌস', 26, 'female'],
  ['মোঃ রফিক উদ্দিন', 58, 'male'],
  ['শিরিন আক্তার', 49, 'female'],
  ['আরিফুল হক', 5, 'male'],
  ['মোছাঃ হালিমা খাতুন', 63, 'female'],
];
const MALE_FIRST = ['মোঃ কামরুল', 'মোঃ আনোয়ার', 'সোহেল', 'মোঃ হাবিবুর', 'নাজমুল', 'মোঃ মোস্তফা', 'রাশেদ', 'মোঃ বেলাল', 'ইমরান', 'মোঃ সেলিম'];
const FEMALE_FIRST = ['মোছাঃ সালমা', 'রুমানা', 'মোছাঃ মর্জিনা', 'তাসলিমা', 'নাজমা', 'মোছাঃ পারুল', 'শাহিদা', 'লাকী', 'মোছাঃ জোৎস্না', 'রেহানা'];
const LAST = ['ইসলাম', 'হোসেন', 'আক্তার', 'খাতুন', 'রহমান', 'বেগম', 'আলী', 'সরকার', 'মন্ডল', 'প্রামানিক'];

// ---------------------------------------------------------------- generator
export function generateSeed(now: number = Date.now()): Dataset {
  const rand = mulberry32(20260214);
  const pick = <T>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const uuid = () => {
    const h = () => Math.floor(rand() * 16).toString(16);
    const s = (n: number) => Array.from({ length: n }, h).join('');
    return `${s(8)}-${s(4)}-4${s(3)}-${'89ab'[Math.floor(rand() * 4)]}${s(3)}-${s(12)}`;
  };
  const iso = (t: number) => new Date(t).toISOString();

  // ---- facilities
  const facilities = [
    { id: DEMO_IDS.facilityRmch, name: 'রাজশাহী মেডিকেল কলেজ হাসপাতাল', district: 'রাজশাহী', type: 'medical_college_hospital' },
    { id: DEMO_IDS.facilitySadar, name: 'রাজশাহী সদর হাসপাতাল', district: 'রাজশাহী', type: 'district_hospital' },
  ];

  // ---- users (1 demo user per role + a second doctor/pharmacist so the 2nd facility has history)
  const users: User[] = [
    { id: DEMO_IDS.doctor, name: 'ডা. ফারহানা ইয়াসমিন', phone: '01710000001', role: 'doctor', facility_id: DEMO_IDS.facilityRmch, bmdc_reg_no: 'A-54321' },
    { id: DEMO_IDS.doctor2, name: 'ডা. মাহমুদুল হাসান', phone: '01710000002', role: 'doctor', facility_id: DEMO_IDS.facilitySadar, bmdc_reg_no: 'A-61234' },
    { id: DEMO_IDS.pharmacist, name: 'মোঃ রফিকুল ইসলাম', phone: '01710000011', role: 'pharmacist', facility_id: DEMO_IDS.facilityRmch, bmdc_reg_no: null },
    { id: DEMO_IDS.pharmacist2, name: 'সাইফুল আলম', phone: '01710000012', role: 'pharmacist', facility_id: DEMO_IDS.facilitySadar, bmdc_reg_no: null },
    { id: DEMO_IDS.admin, name: 'নাসরিন সুলতানা', phone: '01710000021', role: 'admin', facility_id: null, bmdc_reg_no: null },
  ];
  const doctorOf: Record<string, string> = { [DEMO_IDS.facilityRmch]: DEMO_IDS.doctor, [DEMO_IDS.facilitySadar]: DEMO_IDS.doctor2 };
  const pharmacistOf: Record<string, string> = {
    [DEMO_IDS.facilityRmch]: DEMO_IDS.pharmacist,
    [DEMO_IDS.facilitySadar]: DEMO_IDS.pharmacist2,
  };

  // ---- medicines
  const medicines: Medicine[] = [];
  for (const [generic, strength, form, abx, brands] of MEDICINE_CATALOG) {
    for (const brand of brands) {
      medicines.push({ id: uuid(), generic_name: generic, brand_name: brand, strength, form, is_antibiotic: abx });
    }
  }
  const med = (generic: string, brand?: string, form?: string) => {
    const m = medicines.find(
      (x) => x.generic_name === generic && (!brand || x.brand_name === brand) && (!form || x.form === form),
    );
    if (!m) throw new Error(`seed: medicine not found ${generic} ${brand ?? ''}`);
    return m;
  };

  // ---- patients: 20 featured + 100 background patients so history is realistic
  const patients: Patient[] = [];
  const created0 = iso(bdMidnight(now, 30));
  FEATURED_PATIENTS.forEach(([name, age, sex], i) => {
    patients.push({
      id: uuid(),
      health_id: `BD${String(1000000001 + i)}`,
      name,
      age,
      sex,
      phone: i === 0 ? DEMO_PATIENT.phone : `01${pick(['7', '8', '9', '3', '5'])}${String(int(10000000, 99999999))}`,
      created_at: created0,
    });
  });
  for (let i = 0; i < 100; i++) {
    const sex = rand() < 0.5 ? 'male' : 'female';
    patients.push({
      id: uuid(),
      health_id: `BD${String(1000000101 + i)}`,
      name: `${pick(sex === 'male' ? MALE_FIRST : FEMALE_FIRST)} ${pick(LAST)}`,
      age: int(2, 80),
      sex,
      phone: `01${pick(['7', '8', '9', '3', '5'])}${String(int(10000000, 99999999))}`,
      created_at: created0,
    });
  }
  const background = patients.slice(20);

  // ---- common prescribing templates (weights approximate real OPD mix)
  const nonAbx = medicines.filter((m) => !m.is_antibiotic);
  const abx = medicines.filter((m) => m.is_antibiotic && (m.form === 'tablet' || m.form === 'capsule'));
  const common = [
    med('Paracetamol', 'Napa', 'tablet'),
    med('Omeprazole', 'Seclo'),
    med('Esomeprazole', 'Sergel'),
    med('Cetirizine', 'Alatrol'),
    med('Oral Rehydration Salts', 'Orsaline-N'),
    med('Metformin', 'Comet'),
    med('Amlodipine', 'Amdocal'),
    med('Losartan Potassium', 'Angilock'),
    med('Salbutamol', 'Sultolin', 'tablet'),
    med('Calcium Carbonate + Vitamin D3', 'Calbo D'),
  ];

  const prescriptions: Prescription[] = [];
  const items: PrescriptionItem[] = [];
  const dispenses: Dispense[] = [];
  const sms_log: SmsLog[] = [];
  const complaints: Dataset['complaints'] = [];
  const usedActiveCodes = new Set<string>();
  const abxHistory = new Map<string, number[]>(); // `${patient}|${generic}` -> times (to avoid accidental flag #4)

  const newCode = (active: boolean) => {
    for (;;) {
      const c = String(int(0, 9999)).padStart(4, '0');
      if (!active) return c;
      if (!usedActiveCodes.has(c)) {
        usedActiveCodes.add(c);
        return c;
      }
    }
  };

  type Line = { m: Medicine; dose: number; freq: number; days: number; instr: string | null };
  const lineFor = (m: Medicine, scale = 1): Line => {
    const freq = m.is_antibiotic ? pick([2, 3]) : pick([1, 2, 3]);
    const days = m.is_antibiotic ? pick([5, 7]) : pick([3, 5, 7, 10, 30].slice(0, scale > 1 ? 5 : 4));
    const instr = pick(['খাবারের পরে', 'খাবারের আগে', 'রাতে ঘুমানোর আগে', null]);
    return { m, dose: 1, freq, days: days * scale, instr };
  };

  /** Adds one prescription (+ optional dispense) to the dataset. */
  const addRx = (opts: {
    t: number;
    facility: string;
    patient: Patient;
    lines: Line[];
    dispense: boolean;
    dispenseDelayMin?: number;
    pharmacist?: string;
    partial?: boolean;
  }) => {
    const ageMs = now - opts.t;
    const status: Prescription['status'] = opts.dispense ? 'dispensed' : ageMs > 7 * DAY ? 'expired' : 'active';
    const rx: Prescription = {
      id: uuid(),
      code: newCode(status === 'active'),
      patient_id: opts.patient.id,
      doctor_id: doctorOf[opts.facility],
      facility_id: opts.facility,
      status,
      input_mode: pick(['voice', 'voice', 'manual', 'photo']),
      created_at: iso(opts.t),
      expires_at: iso(opts.t + 7 * DAY),
      dispensed_at: null,
    };
    prescriptions.push(rx);
    const given = opts.t + (opts.dispenseDelayMin ?? int(10, 90)) * 60_000;
    for (const l of opts.lines) {
      const quantity = defaultQuantity(l.m.form, l.dose, l.freq, l.days);
      items.push({
        id: uuid(),
        prescription_id: rx.id,
        medicine_id: l.m.id,
        dose: l.dose,
        frequency_per_day: l.freq,
        duration_days: l.days,
        quantity,
        instructions: l.instr,
      });
      if (opts.dispense) {
        const q = opts.partial && quantity > 4 ? Math.floor(quantity / 2) : quantity;
        dispenses.push({
          id: uuid(),
          prescription_id: rx.id,
          pharmacist_id: opts.pharmacist ?? pharmacistOf[opts.facility],
          facility_id: opts.facility,
          medicine_id: l.m.id,
          quantity_given: q,
          given_at: iso(Math.min(given, now - 60_000)),
        });
      }
      if (l.m.is_antibiotic) {
        const k = `${opts.patient.id}|${l.m.generic_name}`;
        abxHistory.set(k, [...(abxHistory.get(k) ?? []), opts.t]);
      }
    }
    if (opts.dispense) rx.dispensed_at = iso(Math.min(given, now - 60_000));
    return rx;
  };

  // ---- normal daily history: 14 days ago .. today (only times before now)
  for (let d = 14; d >= 0; d--) {
    const midnight = bdMidnight(now, d);
    for (const facility of [DEMO_IDS.facilityRmch, DEMO_IDS.facilitySadar]) {
      const count = d === 0 ? int(4, 7) : int(9, 15);
      for (let i = 0; i < count; i++) {
        const t = midnight + 9 * HOUR + Math.floor(rand() * 5 * HOUR);
        if (t > now - 30 * 60_000) continue;
        const patient = pick(background);
        const lines: Line[] = [];
        const n = int(1, 3);
        while (lines.length < n) {
          const m = rand() < 0.7 ? pick(common) : pick(nonAbx.filter((x) => x.form === 'tablet' || x.form === 'capsule'));
          if (!lines.some((l) => l.m.generic_name === m.generic_name)) lines.push(lineFor(m));
        }
        if (rand() < 0.34) {
          // Avoid accidentally giving the same patient the same antibiotic within 7 days.
          const m = pick(abx);
          const prev = abxHistory.get(`${patient.id}|${m.generic_name}`) ?? [];
          if (!prev.some((p) => Math.abs(p - t) < 8 * DAY)) lines.push(lineFor(m));
        }
        const dispense = d > 0 ? rand() < 0.88 : rand() < 0.6;
        addRx({ t, facility, patient, lines, dispense, partial: dispense && rand() < 0.05 });
      }
    }
  }

  // ---- Suspicious #2: Sadar Hospital counter, yesterday — 22 extra large dispenses (≈ 4–5× normal volume)
  {
    const midnight = bdMidnight(now, 1);
    for (let i = 0; i < 22; i++) {
      const t = midnight + 13 * HOUR + i * 9 * 60_000;
      const lines = [lineFor(med('Paracetamol', 'Napa', 'tablet'), 3), lineFor(med('Metformin', 'Comet'), 3)];
      lines.forEach((l) => ((l.freq = 3), (l.days = 30)));
      addRx({ t, facility: DEMO_IDS.facilitySadar, patient: pick(background), lines, dispense: true, dispenseDelayMin: 3 });
    }
  }

  // ---- Suspicious #1: patient replied "0" to the receipt (2 days ago, RMCH)
  {
    const p = patients[2]; // আব্দুল করিম
    const t = bdMidnight(now, 2) + 11 * HOUR;
    const lines: Line[] = [
      { m: med('Azithromycin', 'Zimax', 'tablet'), dose: 1, freq: 1, days: 5, instr: 'খাবারের ১ ঘণ্টা আগে' },
      { m: med('Paracetamol', 'Napa', 'tablet'), dose: 1, freq: 3, days: 5, instr: 'জ্বর থাকলে' },
    ];
    const rx = addRx({ t, facility: DEMO_IDS.facilityRmch, patient: p, lines, dispense: true, dispenseDelayMin: 25 });
    const d0 = dispenses.filter((x) => x.prescription_id === rx.id);
    sms_log.push({
      id: uuid(),
      patient_phone: p.phone,
      type: 'rx',
      body: `সেতু: আপনার প্রেসক্রিপশন — Zimax 500mg, Napa 500mg. কোড: ${rx.code}. ফার্মেসিতে কোডটি দেখান।`,
      sent_at: iso(t + 60_000),
      reply: null,
      replied_at: null,
      flagged: false,
      related_dispense_id: null,
      related_prescription_id: rx.id,
    });
    const receiptId = uuid();
    sms_log.push({
      id: receiptId,
      patient_phone: p.phone,
      type: 'receipt',
      body: 'সেতু: আপনাকে বিনামূল্যে দেওয়া হয়েছে: Zimax x5, Napa x15। না পেয়ে থাকলে 0 লিখে উত্তর দিন।',
      sent_at: d0[0].given_at,
      reply: '0',
      replied_at: iso(new Date(d0[0].given_at).getTime() + 40 * 60_000),
      flagged: true,
      related_dispense_id: d0[0].id,
      related_prescription_id: rx.id,
    });
    complaints.push({
      id: uuid(),
      prescription_id: rx.id,
      dispense_id: d0[0].id,
      sms_id: receiptId,
      patient_phone: p.phone,
      reason: 'রোগী জানিয়েছেন ওষুধ পাননি (SMS উত্তর "0")',
      status: 'open',
      created_at: iso(new Date(d0[0].given_at).getTime() + 40 * 60_000),
    });
  }

  // ---- Suspicious #4: same patient, same antibiotic, twice within 7 days (two facilities)
  {
    const p = patients[6]; // মোঃ শফিকুল ইসলাম
    const cipro = med('Ciprofloxacin', 'Ciprocin');
    const l = (): Line => ({ m: cipro, dose: 1, freq: 2, days: 7, instr: 'খাবারের পরে' });
    addRx({ t: bdMidnight(now, 5) + 10 * HOUR, facility: DEMO_IDS.facilityRmch, patient: p, lines: [l()], dispense: true });
    addRx({ t: bdMidnight(now, 2) + 12 * HOUR, facility: DEMO_IDS.facilitySadar, patient: p, lines: [l()], dispense: true });
  }

  // ---- stock: final quantity per facility/medicine; opening = final + dispensed (ledger balances)
  const stock: Dataset['stock'] = [];
  const stock_movements: StockMovement[] = [];
  const openingAt = iso(bdMidnight(now, 15) + 8 * HOUR);
  const dispensedBy = new Map<string, number>();
  for (const d of dispenses) {
    const k = `${d.facility_id}|${d.medicine_id}`;
    dispensedBy.set(k, (dispensedBy.get(k) ?? 0) + d.quantity_given);
  }
  const lowPicks = new Set(
    [med('Ceftriaxone', 'Ceftron'), med('Salbutamol', 'Ventolin'), med('Zinc Sulfate', 'Zinc B', 'tablet'), med('Omeprazole', 'Seclo')].map(
      (m) => m.id,
    ),
  );
  for (const f of facilities) {
    for (const m of medicines) {
      const unit = lowStockThreshold(m.form) === 100;
      let finalQty = unit ? int(250, 2500) : int(25, 150);
      if (lowPicks.has(m.id) || rand() < 0.02) finalQty = Math.floor(lowStockThreshold(m.form) * rand() * 0.8);
      const dispensed = dispensedBy.get(`${f.id}|${m.id}`) ?? 0;
      const opening = finalQty + dispensed;
      stock_movements.push({
        id: uuid(),
        facility_id: f.id,
        medicine_id: m.id,
        delta: opening,
        reason: 'opening',
        ref_id: null,
        created_by: DEMO_IDS.admin,
        created_at: openingAt,
      });
      stock.push({ facility_id: f.id, medicine_id: m.id, quantity: finalQty, updated_at: iso(now - int(1, 48) * HOUR) });
    }
  }
  for (const d of dispenses) {
    stock_movements.push({
      id: uuid(),
      facility_id: d.facility_id,
      medicine_id: d.medicine_id,
      delta: -d.quantity_given,
      reason: 'dispense',
      ref_id: d.id,
      created_by: d.pharmacist_id,
      created_at: d.given_at,
    });
  }

  // ---- Suspicious #3: 300 Amoxicillin capsules vanished from Sadar store with no ledger entry
  {
    const amox = med('Amoxicillin', 'Moxacil', 'capsule');
    const s = stock.find((x) => x.facility_id === DEMO_IDS.facilitySadar && x.medicine_id === amox.id)!;
    s.quantity = Math.max(0, s.quantity - 300);
    if (s.quantity === 0) s.quantity = 40;
  }

  return {
    facilities,
    users,
    patients,
    medicines,
    prescriptions,
    prescription_items: items,
    dispenses,
    stock,
    stock_movements,
    sms_log,
    complaints,
  };
}
