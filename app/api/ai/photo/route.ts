/**
 * POST /api/ai/photo  multipart: image=<jpeg|png|webp>  → { items }
 * The browser downsizes photos to ≤1600 px JPEG first (keeps uploads under Vercel's 4.5 MB body limit).
 * Returns a DRAFT only; nothing is saved.
 */
import { NextResponse } from 'next/server';
import { AiError, draftFromPhoto } from '@/lib/ai';
import { requireApiRole } from '@/lib/auth';

export const maxDuration = 60;
const MAX_IMAGE = 4 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function POST(req: Request) {
  const { error } = await requireApiRole('doctor');
  if (error) return error;

  const form = await req.formData().catch(() => null);
  const image = form?.get('image');
  if (!(image instanceof File) || image.size === 0) return NextResponse.json({ error: 'ছবি পাওয়া যায়নি' }, { status: 400 });
  if (image.size > MAX_IMAGE) return NextResponse.json({ error: 'ছবি খুব বড় (সর্বোচ্চ ৪ MB)' }, { status: 413 });
  if (!TYPES.has(image.type)) return NextResponse.json({ error: 'শুধু JPEG/PNG/WebP ছবি' }, { status: 415 });

  try {
    const base64 = Buffer.from(await image.arrayBuffer()).toString('base64');
    return NextResponse.json(await draftFromPhoto(base64, image.type));
  } catch (e) {
    if (e instanceof AiError) return NextResponse.json({ error: e.message }, { status: 502 });
    console.error('[ai/photo]', e);
    return NextResponse.json({ error: 'AI প্রক্রিয়াকরণ ব্যর্থ' }, { status: 500 });
  }
}
