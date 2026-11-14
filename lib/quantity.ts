/**
 * Quantity rules shared by the doctor form, the seed generator and the pharmacy screen.
 */

/** Forms counted per unit (tablet, capsule, sachet). Everything else (syrup, cream, inhaler…) is per pack. */
export const UNIT_FORMS = new Set(['tablet', 'capsule', 'sachet']);

/** quantity = dose × frequency_per_day × duration_days for unit forms; 1 pack otherwise. Doctor may edit. */
export function defaultQuantity(form: string | null | undefined, dose: number, frequencyPerDay: number, durationDays: number) {
  if (form && !UNIT_FORMS.has(form)) return 1;
  return Math.max(1, Math.ceil(dose * frequencyPerDay * durationDays));
}

/** Low-stock threshold used by the pharmacy stock page and admin dashboard. */
export function lowStockThreshold(form: string | null | undefined) {
  return form && !UNIT_FORMS.has(form) ? 20 : 100;
}

export const FORM_LABEL_BN: Record<string, string> = {
  tablet: 'ট্যাবলেট',
  capsule: 'ক্যাপসুল',
  syrup: 'সিরাপ',
  injection: 'ইনজেকশন',
  sachet: 'স্যাশে',
  inhaler: 'ইনহেলার',
  cream: 'ক্রিম',
  drops: 'ড্রপ',
};

/** Unit word used in SMS / pharmacy UI. */
export function unitLabelBn(form: string | null | undefined) {
  if (form === 'tablet' || form === 'capsule') return 'টি';
  if (form === 'sachet') return 'প্যাকেট';
  if (form === 'syrup') return 'বোতল';
  if (form === 'cream') return 'টিউব';
  return 'টি';
}
