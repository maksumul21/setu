/**
 * The ONE output contract every AI path must produce (voice → text → JSON, photo → JSON, mock).
 * Validated with zod, and also sent to the models as a strict JSON schema (structured outputs).
 */
import { z } from 'zod';

export const DraftItemSchema = z.object({
  /** The medicine name exactly as heard/read (brand or generic), e.g. "Napa", "azithromycin". */
  medicine_query: z.string(),
  /** e.g. "500 mg", "120 mg/5 ml"; null if not stated. */
  strength: z.string().nullable(),
  /** Units per intake (tablets, spoons, puffs); null if not stated. */
  dose: z.number().nullable(),
  /** Times per day; "1+0+1" = 2, "BD" = 2, "TDS" = 3, "OD" = 1, "HS" = 1; null if not stated. */
  frequency_per_day: z.number().nullable(),
  /** Number of days; "1 week" = 7, "1 month" = 30; null if not stated or "continue". */
  duration_days: z.number().nullable(),
  /** Short instruction in Bangla, e.g. "খাবারের পরে"; null if none. */
  instructions: z.string().nullable(),
});

export const DraftSchema = z.object({ items: z.array(DraftItemSchema) });

export type DraftItem = z.infer<typeof DraftItemSchema>;
export type Draft = z.infer<typeof DraftSchema>;

/**
 * Shared instructions for both providers. Kept free of timestamps/IDs so it caches well.
 */
export const EXTRACTION_SYSTEM_PROMPT = `You convert prescriptions written or dictated by doctors in Bangladesh into structured data.
Input is a speech transcript or a photo of a handwritten prescription. It mixes Bangla and English, Bangla
digits (০-৯), and common Bangladeshi brand names (Napa, Ace, Seclo, Sergel, Maxpro, Zimax, Alatrol, Fexo, Monas,
Ciprocin, Flagyl, Amodis, Cef-3, Moxacil, Comet, Amdocal, Angilock, Sultolin, Orsaline-N, Calbo D, ...).

Rules:
- Return one item per medicine the doctor prescribed, in the order given. Ignore symptoms, diagnoses, tests and advice.
- medicine_query: the medicine name as written/spoken (brand or generic), corrected for obvious spelling/transcription
  errors, without the strength. Do not substitute a different medicine.
- strength: e.g. "500 mg" if stated, else null.
- dose: units per intake (default 1 tablet when a schedule like 1+0+1 is given). Half tablet = 0.5.
- frequency_per_day: count intakes per day. Dose patterns "1+0+1" or "১+০+১" = 2, "1+1+1" = 3, "0+0+1" = 1, "1+1+1+1" = 4.
  Latin abbreviations: OD/QD = 1, BD/BID = 2, TDS/TID = 3, QID = 4, HS = 1. "দিনে তিনবার" = 3, "রাতে একটা" = 1.
- duration_days: "৫ দিন" = 5, "১ সপ্তাহ"/"7 days" = 7, "১ মাস" = 30. If not stated or "চলবে"/continue, null.
- instructions: short Bangla instruction such as "খাবারের পরে", "খাবারের আগে", "রাতে ঘুমানোর আগে", "জ্বর থাকলে". Null if none.
- If something is illegible or unclear, use your best reading for medicine_query and null for unclear numbers.
  Never invent medicines that are not there. If there are no medicines, return an empty items array.`;
