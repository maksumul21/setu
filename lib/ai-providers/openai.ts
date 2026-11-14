/**
 * OpenAI provider: Whisper speech-to-text (always OpenAI — the brief specifies Whisper), plus an
 * alternative structuring/vision path when AI_PROVIDER=openai. Model names are env-configurable
 * because OpenAI's lineup changes often.
 */
import 'server-only';
import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import { DraftSchema, EXTRACTION_SYSTEM_PROMPT, type Draft } from './schema';

const TRANSCRIBE_MODEL = process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1';
const CHAT_MODEL = process.env.OPENAI_MODEL || 'gpt-4o';

let client: OpenAI | null = null;
const openai = () => (client ??= new OpenAI()); // reads OPENAI_API_KEY

/** Audio (webm/ogg/mp4/wav from MediaRecorder) → text. Bangla prompt hint improves mixed-language accuracy. */
export async function transcribeWhisper(audio: File): Promise<string> {
  const res = await openai().audio.transcriptions.create({
    file: audio,
    model: TRANSCRIBE_MODEL,
    // A short vocabulary hint: Bangla prescription words + common brand names.
    prompt: 'প্রেসক্রিপশন: Napa 500, দিনে তিনবার, পাঁচ দিন, খাবারের পরে, Seclo, Zimax, Alatrol, 1+0+1',
  });
  return res.text.trim();
}

async function parse(messages: OpenAI.Chat.ChatCompletionMessageParam[]): Promise<Draft> {
  const res = await openai().chat.completions.parse({
    model: CHAT_MODEL,
    messages: [{ role: 'system', content: EXTRACTION_SYSTEM_PROMPT }, ...messages],
    response_format: zodResponseFormat(DraftSchema, 'prescription'),
  });
  const msg = res.choices[0]?.message;
  if (msg?.refusal) throw new Error('AI declined the request');
  if (!msg?.parsed) throw new Error('AI returned no parseable prescription');
  return msg.parsed;
}

export function structureTranscriptOpenAI(transcript: string): Promise<Draft> {
  return parse([{ role: 'user', content: `Doctor's dictation transcript:\n<transcript>\n${transcript}\n</transcript>` }]);
}

export function structureImageOpenAI(base64: string, mediaType: string): Promise<Draft> {
  return parse([
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: `data:${mediaType};base64,${base64}` } },
        { type: 'text', text: 'Extract the prescribed medicines from this prescription photo.' },
      ],
    },
  ]);
}

export function describeOpenAIError(e: unknown): string {
  if (e instanceof OpenAI.AuthenticationError) return 'AI কী (OPENAI_API_KEY) সঠিক নয়';
  if (e instanceof OpenAI.RateLimitError) return 'AI এখন ব্যস্ত, একটু পরে চেষ্টা করুন';
  if (e instanceof OpenAI.APIConnectionError) return 'AI সার্ভারে সংযোগ হয়নি';
  if (e instanceof OpenAI.APIError) return `AI ত্রুটি (${e.status})`;
  return (e as Error)?.message ?? 'AI ত্রুটি';
}
