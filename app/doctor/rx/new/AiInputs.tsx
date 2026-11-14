'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import type { MatchedItem } from '@/lib/ai';
import { bn } from '@/lib/time';

export interface AiDraftResult {
  mode: 'voice' | 'photo';
  transcript?: string;
  items: MatchedItem[];
}

const MAX_SECONDS = 180;

/** Pick a recording format the browser supports (Chrome: webm/opus, Safari: mp4). */
function pickMime(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return options.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? '';
}

async function postJson(url: string, init: RequestInit) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'AI প্রক্রিয়াকরণ ব্যর্থ');
  return data;
}

/**
 * Big mic button (record/stop with timer) + camera/upload button.
 * Both send to the server and hand back a DRAFT via onDraft — nothing is saved here.
 */
export default function AiInputs({ onDraft, disabled }: { onDraft: (r: AiDraftResult) => void; disabled?: boolean }) {
  const [state, setState] = useState<'idle' | 'recording' | 'processing'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      recRef.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('এই ব্রাউজারে মাইক্রোফোন ব্যবহার করা যাচ্ছে না (HTTPS প্রয়োজন)। নিচে লিখে দিন।');
      setTyping(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        upload(new Blob(chunks.current, { type: rec.mimeType || 'audio/webm' }));
      };
      rec.start();
      recRef.current = rec;
      setSeconds(0);
      setState('recording');
      timer.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_SECONDS) stop();
          return s + 1;
        });
      }, 1000);
    } catch {
      setError('মাইক্রোফোনের অনুমতি পাওয়া যায়নি। অনুমতি দিন, অথবা নিচে লিখে দিন।');
      setTyping(true);
    }
  }

  function stop() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (recRef.current?.state === 'recording') recRef.current.stop();
    setState('processing');
  }

  async function upload(blob: Blob) {
    try {
      const ext = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('ogg') ? 'ogg' : 'webm';
      const fd = new FormData();
      fd.append('audio', new File([blob], `dictation.${ext}`, { type: blob.type.split(';')[0] }));
      const data = await postJson('/api/ai/voice', { method: 'POST', body: fd });
      onDraft({ mode: 'voice', transcript: data.transcript, items: data.items });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setState('idle');
    }
  }

  async function submitText() {
    if (!text.trim()) return;
    setState('processing');
    setError(null);
    try {
      const data = await postJson('/api/ai/voice', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      onDraft({ mode: 'voice', transcript: data.transcript, items: data.items });
      setTyping(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setState('idle');
    }
  }

  /** Downscale to ≤1600 px JPEG in the browser: faster upload, stays under serverless body limits. */
  async function onPhoto(file: File) {
    setError(null);
    setState('processing');
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('ছবি প্রস্তুত করা যায়নি'))), 'image/jpeg', 0.85));
      const fd = new FormData();
      fd.append('image', new File([blob], 'prescription.jpg', { type: 'image/jpeg' }));
      const data = await postJson('/api/ai/photo', { method: 'POST', body: fd });
      onDraft({ mode: 'photo', items: data.items });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setState('idle');
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const mmss = `${bn(Math.floor(seconds / 60))}:${bn(seconds % 60).padStart(2, '০')}`;
  const busy = state === 'processing';

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {state === 'recording' ? (
          <button
            onClick={stop}
            className="btn col-span-2 min-h-[88px] flex-col gap-1 bg-red-600 text-white hover:bg-red-700 sm:col-span-1"
            aria-label="রেকর্ডিং থামান"
          >
            <span className="flex items-center gap-2 text-lg">
              <span className="h-3 w-3 animate-pulse rounded-full bg-white" />
              থামান · {mmss}
            </span>
            <span className="text-sm font-normal text-white/90">ওষুধের নাম, মাত্রা, দিনে কতবার, কতদিন বলুন</span>
          </button>
        ) : (
          <button
            onClick={start}
            disabled={busy || disabled}
            className="btn-primary col-span-2 min-h-[88px] flex-col gap-1 sm:col-span-1"
          >
            <Icon name="mic" className="h-8 w-8" />
            <span className="text-lg">{busy ? 'AI বুঝে নিচ্ছে…' : 'বলে লিখুন'}</span>
          </button>
        )}
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy || state === 'recording' || disabled}
          className="btn-secondary min-h-[88px] flex-col gap-1"
        >
          <Icon name="camera" className="h-8 w-8" />
          <span>ছবি তুলুন / আপলোড</span>
        </button>
        <button
          onClick={() => setTyping((v) => !v)}
          disabled={busy || state === 'recording' || disabled}
          className="btn-secondary min-h-[88px] flex-col gap-1"
        >
          <Icon name="sms" className="h-8 w-8" />
          <span>লিখে দিন</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && onPhoto(e.target.files[0])}
        />
      </div>

      {busy && (
        <div className="flex items-center gap-3 rounded-xl bg-brand-50 px-4 py-3 text-brand-800" role="status">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
          AI খসড়া তৈরি করছে…
        </div>
      )}

      {typing && !busy && (
        <div className="card flex flex-col gap-2">
          <label className="label" htmlFor="dictation">
            প্রেসক্রিপশন লিখুন (বাংলা/ইংরেজি) — AI সারিতে সাজিয়ে দেবে
          </label>
          <textarea
            id="dictation"
            className="input min-h-[96px] py-3"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="যেমন: Napa 500 1+1+1 ৫ দিন খাবারের পরে, Seclo 20 খাবারের আগে ১৪ দিন"
          />
          <button className="btn-primary self-start" onClick={submitText} disabled={!text.trim()}>
            খসড়া তৈরি করুন
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
          {error}
        </div>
      )}
    </div>
  );
}
