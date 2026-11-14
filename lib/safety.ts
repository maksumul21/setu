/**
 * Rule-based prescription safety checks. Runs in the browser on every edit of the draft
 * (and can run on the server). Warnings are NON-BLOCKING: they inform, the doctor decides.
 *
 * ⚠️  CLINICAL REVIEW REQUIRED ⚠️
 * The interaction list below is a small hackathon demo set of well-known pairs. It is NOT a
 * complete or validated drug-interaction database and must be reviewed by a clinical pharmacologist
 * (and ideally replaced with a maintained source) before any real-world use.
 */
import type { Medicine } from './types';

export type SafetyLevel = 'warning' | 'info';

export interface SafetyWarning {
  id: string;
  level: SafetyLevel;
  title: string;
  detail?: string;
}

type Med = Pick<Medicine, 'id' | 'generic_name' | 'brand_name' | 'is_antibiotic'>;

const name = (m: Med) => m.brand_name ?? m.generic_name;
const g = (m: Med) => m.generic_name.toLowerCase();

/** Generic-name keyword groups used by the rules. */
const GROUPS: Record<string, string[]> = {
  warfarin: ['warfarin'],
  aspirin: ['aspirin'],
  nsaid: ['ibuprofen', 'diclofenac', 'naproxen', 'ketorolac', 'mefenamic'],
  macrolideStrong: ['clarithromycin', 'erythromycin'],
  statinCyp3a4: ['simvastatin', 'atorvastatin'],
  metronidazole: ['metronidazole'],
  quinolone: ['ciprofloxacin', 'levofloxacin'],
  doxycycline: ['doxycycline'],
  cations: ['antacid', 'calcium', 'ferrous', 'zinc'],
  clopidogrel: ['clopidogrel'],
  ppiCyp2c19: ['omeprazole', 'esomeprazole'],
  arb: ['losartan'],
  diuretic: ['furosemide', 'hydrochlorothiazide'],
  fluconazole: ['fluconazole'],
  qtDrug: ['domperidone'],
  qtInhibitor: ['clarithromycin', 'erythromycin', 'fluconazole'],
  betaBlocker: ['atenolol', 'bisoprolol'],
  salbutamol: ['salbutamol'],
};

const inGroup = (m: Med, group: string) => GROUPS[group].some((k) => g(m).includes(k));

/** Pair rules: [groupA, groupB, Bangla message]. CLINICAL REVIEW REQUIRED (see header). */
const INTERACTIONS: [string, string, string][] = [
  ['warfarin', 'aspirin', 'রক্তক্ষরণের ঝুঁকি বাড়ে'],
  ['warfarin', 'nsaid', 'রক্তক্ষরণের ঝুঁকি বাড়ে (NSAID)'],
  ['warfarin', 'metronidazole', 'ওয়ারফারিনের প্রভাব বাড়ে — INR বাড়তে পারে'],
  ['warfarin', 'quinolone', 'ওয়ারফারিনের প্রভাব বাড়তে পারে — INR পর্যবেক্ষণ করুন'],
  ['warfarin', 'macrolideStrong', 'ওয়ারফারিনের প্রভাব বাড়তে পারে — INR পর্যবেক্ষণ করুন'],
  ['warfarin', 'fluconazole', 'ওয়ারফারিনের প্রভাব বাড়ে — INR পর্যবেক্ষণ করুন'],
  ['macrolideStrong', 'statinCyp3a4', 'স্ট্যাটিনের মাত্রা বাড়ে — পেশি ক্ষয়ের (মায়োপ্যাথি) ঝুঁকি'],
  ['fluconazole', 'statinCyp3a4', 'স্ট্যাটিনের মাত্রা বাড়ে — মায়োপ্যাথির ঝুঁকি'],
  ['quinolone', 'cations', 'অ্যান্টাসিড/ক্যালসিয়াম/আয়রন/জিঙ্ক শোষণ কমায় — অন্তত ২ ঘণ্টা আগে বা ৬ ঘণ্টা পরে দিন'],
  ['doxycycline', 'cations', 'অ্যান্টাসিড/ক্যালসিয়াম/আয়রন শোষণ কমায় — ২–৩ ঘণ্টা ব্যবধানে দিন'],
  ['clopidogrel', 'ppiCyp2c19', 'ক্লোপিডোগ্রেলের কার্যকারিতা কমতে পারে — প্যান্টোপ্রাজল বিবেচনা করুন'],
  ['arb', 'nsaid', 'কিডনির ক্ষতি ও রক্তচাপ নিয়ন্ত্রণ কমার ঝুঁকি'],
  ['diuretic', 'nsaid', 'কিডনির ক্ষতির ঝুঁকি, ডাইউরেটিকের প্রভাব কমে'],
  ['qtDrug', 'qtInhibitor', 'QT দীর্ঘায়িত হয়ে হৃৎস্পন্দনে সমস্যার ঝুঁকি'],
  ['betaBlocker', 'salbutamol', 'বিটা-ব্লকার স্যালবিউটামলের কাজ কমায় — হাঁপানিতে সতর্ক থাকুন'],
];

/** Single-drug advice. CLINICAL REVIEW REQUIRED (see header). */
const SINGLE: [string, string][] = [['metronidazole', 'মেট্রোনিডাজল চলাকালীন ও শেষের ৪৮ ঘণ্টা পর্যন্ত অ্যালকোহল নিষেধ — রোগীকে জানান']];

/**
 * Check a draft. `meds` are the rows that have a matched medicine (unmatched rows are ignored).
 */
export function checkSafety(meds: Med[]): SafetyWarning[] {
  const out: SafetyWarning[] = [];

  // 1. Same medicine or same generic twice.
  const seen = new Map<string, Med>();
  for (const m of meds) {
    const key = g(m);
    const prev = seen.get(key);
    if (prev) {
      out.push({
        id: `dup:${key}`,
        level: 'warning',
        title: `একই ওষুধ দুইবার: ${m.generic_name}`,
        detail: prev.id === m.id ? `${name(m)} দুইবার লেখা হয়েছে` : `${name(prev)} ও ${name(m)} একই জেনেরিক`,
      });
    } else seen.set(key, m);
  }
  // Two NSAIDs (incl. aspirin) — duplicate class.
  const nsaids = meds.filter((m) => inGroup(m, 'nsaid') || inGroup(m, 'aspirin'));
  const nsaidGenerics = new Set(nsaids.map(g));
  if (nsaidGenerics.size > 1) {
    out.push({
      id: 'dup:nsaid',
      level: 'warning',
      title: 'একাধিক ব্যথানাশক (NSAID)',
      detail: `${nsaids.map(name).join(' + ')} — পাকস্থলীতে রক্তক্ষরণের ঝুঁকি`,
    });
  }

  // 2. Antibiotics.
  const abx = meds.filter((m) => m.is_antibiotic);
  const abxGenerics = new Set(abx.map(g));
  if (abxGenerics.size > 1) {
    out.push({
      id: 'abx:multiple',
      level: 'warning',
      title: `একাধিক অ্যান্টিবায়োটিক (${abxGenerics.size.toLocaleString('bn-BD')}টি)`,
      detail: abx.map(name).join(' + '),
    });
  }
  if (abx.length > 0) {
    out.push({
      id: 'abx:reminder',
      level: 'warning',
      title: 'অ্যান্টিবায়োটিক কি সত্যিই প্রয়োজন?',
      detail: 'সর্দি-কাশি, ভাইরাল জ্বর ও সাধারণ ডায়রিয়ায় সাধারণত অ্যান্টিবায়োটিক লাগে না।',
    });
  }

  // 3. Interactions.
  for (const [a, b, msg] of INTERACTIONS) {
    const ma = meds.find((m) => inGroup(m, a));
    const mb = meds.find((m) => inGroup(m, b) && m !== ma);
    if (ma && mb) out.push({ id: `ix:${a}:${b}`, level: 'warning', title: `${name(ma)} + ${name(mb)}`, detail: msg });
  }
  for (const [grp, msg] of SINGLE) {
    const m = meds.find((x) => inGroup(x, grp));
    if (m) out.push({ id: `one:${grp}`, level: 'info', title: name(m), detail: msg });
  }

  return out;
}
