/**
 * Claude provider: transcript → JSON and prescription photo → JSON, using structured outputs
 * (betaZodOutputFormat) so the reply is guaranteed to match DraftSchema.
 *
 * Server-side refusal fallback is enabled ("default" routing): if a safety classifier declines a
 * request, the API retries it on a fallback model inside the same call, so a doctor's draft isn't
 * lost to a false positive. Remove `fallbacks` + the beta to opt out.
 */
import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { DraftSchema, EXTRACTION_SYSTEM_PROMPT, type Draft } from './schema';

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic()); // reads ANTHROPIC_API_KEY

export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

async function extract(
  content: Anthropic.Beta.BetaContentBlockParam[],
  effort: 'low' | 'medium',
): Promise<Draft> {
  const response = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    // Extraction is a bounded task; effort trades depth for latency (doctor is waiting).
    output_config: { effort, format: betaZodOutputFormat(DraftSchema) },
    system: [{ type: 'text', text: EXTRACTION_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error(`AI declined the request (${response.stop_details?.category ?? 'unknown'})`);
  }
  if (response.stop_reason === 'max_tokens') throw new Error('AI response was cut off');
  if (!response.parsed_output) throw new Error('AI returned no parseable prescription');
  return response.parsed_output;
}

/** Spoken transcript (Bangla/English mix) → structured draft. */
export function structureTranscriptClaude(transcript: string): Promise<Draft> {
  return extract(
    [{ type: 'text', text: `Doctor's dictation transcript:\n<transcript>\n${transcript}\n</transcript>` }],
    'low',
  );
}

/** Photo of a handwritten prescription → structured draft. Handwriting needs more care: medium effort. */
export function structureImageClaude(base64: string, mediaType: ImageMediaType): Promise<Draft> {
  return extract(
    [
      { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
      { type: 'text', text: 'Extract the prescribed medicines from this prescription photo.' },
    ],
    'medium',
  );
}

/** Map SDK errors to short messages for the doctor (never leak keys or raw payloads). */
export function describeClaudeError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'AI কী (ANTHROPIC_API_KEY) সঠিক নয়';
  if (e instanceof Anthropic.RateLimitError) return 'AI এখন ব্যস্ত, একটু পরে চেষ্টা করুন';
  if (e instanceof Anthropic.BadRequestError) return 'AI অনুরোধ গ্রহণ করেনি (ছবি/অডিও সমর্থিত নয়?)';
  if (e instanceof Anthropic.APIConnectionError) return 'AI সার্ভারে সংযোগ হয়নি';
  if (e instanceof Anthropic.APIError) return `AI ত্রুটি (${e.status})`;
  return (e as Error)?.message ?? 'AI ত্রুটি';
}
