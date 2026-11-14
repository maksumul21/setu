/**
 * AI entry point. AI_MODE=mock (default) returns realistic canned drafts after 1.5 s so the demo
 * always works with zero keys. AI_MODE=live uses:
 *   - speech-to-text: OpenAI Whisper (OPENAI_API_KEY)
 *   - structuring + photo reading: Claude (ANTHROPIC_API_KEY) or OpenAI (OPENAI_API_KEY);
 *     AI_PROVIDER=anthropic|openai, default = whichever key is set (Anthropic preferred).
 *
 * Everything returned here is a DRAFT. The doctor reviews/edits every row and must press
 * "নিশ্চিত করুন" before anything is saved — nothing in this file writes to the database.
 */
import 'server-only';
import { listMedicines } from './db';
import { env } from './env';
import { rankMedicines } from './match';
import type { Medicine } from './types';
import type { Draft, DraftItem } from './ai-providers/schema';
import { DraftSchema } from './ai-providers/schema';

export type AiProvider = 'anthropic' | 'openai';

export function aiProvider(): AiProvider | null {
  const want = process.env.AI_PROVIDER;
  const hasA = Boolean(process.env.ANTHROPIC_API_KEY);
  const hasO = Boolean(process.env.OPENAI_API_KEY);
  if (want === 'anthropic' && hasA) return 'anthropic';
  if (want === 'openai' && hasO) return 'openai';
  return hasA ? 'anthropic' : hasO ? 'openai' : null;
}

export class AiError extends Error {}

// ------------------------------------------------------------------ mock data

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A typical OPD dictation: cold/fever, with an antibiotic the safety check should question. */
export const MOCK_TRANSCRIPT =
  'রোগীর জ্বর আর সর্দি, তিন দিন ধরে। Napa 500 দিনে তিনবার পাঁচ দিন খাবারের পরে। Alatrol 10 রাতে একটা সাত দিন। Azithromycin 500 দিনে একবার তিন দিন খাবারের এক ঘণ্টা আগে।';

const MOCK_VOICE: Draft = {
  items: [
    { medicine_query: 'Napa', strength: '500 mg', dose: 1, frequency_per_day: 3, duration_days: 5, instructions: 'খাবারের পরে' },
    { medicine_query: 'Alatrol', strength: '10 mg', dose: 1, frequency_per_day: 1, duration_days: 7, instructions: 'রাতে ঘুমানোর আগে' },
    { medicine_query: 'Azithromycin', strength: '500 mg', dose: 1, frequency_per_day: 1, duration_days: 3, instructions: 'খাবারের ১ ঘণ্টা আগে' },
  ],
};

/** A handwritten "1+0+1" style prescription: two antibiotics + metronidazole → several warnings. */
const MOCK_PHOTO: Draft = {
  items: [
    { medicine_query: 'Moxacil', strength: '500 mg', dose: 1, frequency_per_day: 3, duration_days: 7, instructions: 'খাবারের পরে' },
    { medicine_query: 'Flagyl', strength: '400 mg', dose: 1, frequency_per_day: 3, duration_days: 5, instructions: 'খাবারের পরে' },
    { medicine_query: 'Seclo', strength: '20 mg', dose: 1, frequency_per_day: 2, duration_days: 14, instructions: 'খাবারের আগে' },
    { medicine_query: 'Ostocal D', strength: null, dose: 1, frequency_per_day: 1, duration_days: 30, instructions: null },
  ],
};

// ------------------------------------------------------------------ matching

export interface MatchedItem extends DraftItem {
  /** Best catalogue match, or null if nothing matched well enough (doctor must pick). */
  medicine: Medicine | null;
  /** Other plausible rows so the doctor can switch with one tap. */
  alternatives: Medicine[];
}

const MIN_SCORE = 6; // below this we don't trust the match

/** Fuzzy-match each AI item's medicine_query (+ strength) against the medicines table. */
export async function matchDraft(draft: Draft): Promise<MatchedItem[]> {
  const meds = await listMedicines();
  return draft.items.map((it) => {
    const ranked = rankMedicines(`${it.medicine_query} ${it.strength ?? ''}`, meds, 5);
    const best = ranked[0] && ranked[0].score >= MIN_SCORE ? ranked[0].medicine : null;
    return { ...it, medicine: best, alternatives: ranked.map((r) => r.medicine).filter((m) => m.id !== best?.id).slice(0, 4) };
  });
}

/** Clamp numbers the model returns into sane ranges; nulls stay null (the UI fills defaults). */
function sanitize(draft: Draft): Draft {
  const num = (v: number | null, lo: number, hi: number) => (v == null || !Number.isFinite(v) ? null : Math.min(hi, Math.max(lo, v)));
  return {
    items: draft.items.slice(0, 20).map((i) => ({
      medicine_query: i.medicine_query.trim().slice(0, 80),
      strength: i.strength?.trim().slice(0, 40) || null,
      dose: num(i.dose, 0.25, 20),
      frequency_per_day: i.frequency_per_day == null ? null : Math.round(num(i.frequency_per_day, 1, 8)!),
      duration_days: i.duration_days == null ? null : Math.round(num(i.duration_days, 1, 365)!),
      instructions: i.instructions?.trim().slice(0, 100) || null,
    })),
  };
}

// ------------------------------------------------------------------ public API

async function structureTranscript(transcript: string): Promise<Draft> {
  const p = aiProvider();
  if (!p) throw new AiError('AI কী সেট করা নেই (ANTHROPIC_API_KEY বা OPENAI_API_KEY)');
  if (p === 'anthropic') {
    const { structureTranscriptClaude, describeClaudeError } = await import('./ai-providers/anthropic');
    return structureTranscriptClaude(transcript).catch((e) => Promise.reject(new AiError(describeClaudeError(e))));
  }
  const { structureTranscriptOpenAI, describeOpenAIError } = await import('./ai-providers/openai');
  return structureTranscriptOpenAI(transcript).catch((e) => Promise.reject(new AiError(describeOpenAIError(e))));
}

/** Voice: audio → transcript → structured draft → matched rows. */
export async function draftFromVoice(audio: File): Promise<{ transcript: string; items: MatchedItem[] }> {
  if (env.aiMode === 'mock') {
    await sleep(1500);
    return { transcript: MOCK_TRANSCRIPT, items: await matchDraft(MOCK_VOICE) };
  }
  if (!process.env.OPENAI_API_KEY) throw new AiError('ভয়েস লেখার জন্য OPENAI_API_KEY (Whisper) প্রয়োজন');
  const { transcribeWhisper, describeOpenAIError } = await import('./ai-providers/openai');
  const transcript = await transcribeWhisper(audio).catch((e) => Promise.reject(new AiError(describeOpenAIError(e))));
  if (!transcript) return { transcript: '', items: [] };
  const draft = DraftSchema.parse(await structureTranscript(transcript));
  return { transcript, items: await matchDraft(sanitize(draft)) };
}

/** Typed/pasted dictation text → draft (also lets the doctor fix a bad transcript and re-run). */
export async function draftFromText(text: string): Promise<{ items: MatchedItem[] }> {
  if (env.aiMode === 'mock') {
    await sleep(1500);
    return { items: await matchDraft(MOCK_VOICE) };
  }
  const draft = DraftSchema.parse(await structureTranscript(text));
  return { items: await matchDraft(sanitize(draft)) };
}

/** Photo of a handwritten prescription → draft. */
export async function draftFromPhoto(base64: string, mediaType: string): Promise<{ items: MatchedItem[] }> {
  if (env.aiMode === 'mock') {
    await sleep(1500);
    return { items: await matchDraft(MOCK_PHOTO) };
  }
  const p = aiProvider();
  if (!p) throw new AiError('AI কী সেট করা নেই (ANTHROPIC_API_KEY বা OPENAI_API_KEY)');
  let draft: Draft;
  if (p === 'anthropic') {
    const { structureImageClaude, describeClaudeError } = await import('./ai-providers/anthropic');
    draft = await structureImageClaude(base64, mediaType as 'image/jpeg').catch((e) => Promise.reject(new AiError(describeClaudeError(e))));
  } else {
    const { structureImageOpenAI, describeOpenAIError } = await import('./ai-providers/openai');
    draft = await structureImageOpenAI(base64, mediaType).catch((e) => Promise.reject(new AiError(describeOpenAIError(e))));
  }
  return { items: await matchDraft(sanitize(DraftSchema.parse(draft))) };
}
