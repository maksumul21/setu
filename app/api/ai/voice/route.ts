/**
 * POST /api/ai/voice  multipart: audio=<recording>  → { transcript, items }
 *                     or JSON: { text }           → { transcript: text, items }  (re-run on edited text)
 * Returns a DRAFT only; nothing is saved.
 */
import { NextResponse } from 'next/server';
import { AiError, draftFromText, draftFromVoice } from '@/lib/ai';
import { requireApiRole } from '@/lib/auth';

export const maxDuration = 60; // Whisper + LLM can take a while on Vercel
const MAX_AUDIO = 10 * 1024 * 1024; // ~10 min of opus audio

export async function POST(req: Request) {
  const { error } = await requireApiRole('doctor');
  if (error) return error;

  try {
    if ((req.headers.get('content-type') ?? '').includes('application/json')) {
      const { text } = (await req.json().catch(() => ({}))) as { text?: string };
      const t = String(text ?? '').trim().slice(0, 4000);
      if (!t) return NextResponse.json({ error: 'লেখা খালি' }, { status: 400 });
      return NextResponse.json({ transcript: t, ...(await draftFromText(t)) });
    }

    const form = await req.formData().catch(() => null);
    const audio = form?.get('audio');
    if (!(audio instanceof File) || audio.size === 0) return NextResponse.json({ error: 'অডিও পাওয়া যায়নি' }, { status: 400 });
    if (audio.size > MAX_AUDIO) return NextResponse.json({ error: 'রেকর্ডিং খুব বড়' }, { status: 413 });
    if (!/^(audio|video)\//.test(audio.type)) return NextResponse.json({ error: 'অডিও ফরম্যাট সমর্থিত নয়' }, { status: 415 });

    return NextResponse.json(await draftFromVoice(audio));
  } catch (e) {
    if (e instanceof AiError) return NextResponse.json({ error: e.message }, { status: 502 });
    console.error('[ai/voice]', e);
    return NextResponse.json({ error: 'AI প্রক্রিয়াকরণ ব্যর্থ' }, { status: 500 });
  }
}
