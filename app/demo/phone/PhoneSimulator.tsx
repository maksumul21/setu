'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { bn, fmtTime } from '@/lib/time';
import type { SmsLog } from '@/lib/types';

interface DemoData {
  phones: { phone: string; last_at: string }[];
  phone: string | null;
  messages: SmsLog[];
}

/** Turn URLs in an SMS into tappable links. */
function Linkify({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/\S+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all text-brand-700 underline">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export default function PhoneSimulator() {
  const [data, setData] = useState<DemoData | null>(null);
  // "Follow" = always show the number that received the newest SMS (best for live demos).
  const [follow, setFollow] = useState(true);
  const [phone, setPhone] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    const qs = !follow && phone ? `?phone=${encodeURIComponent(phone)}` : '';
    const res = await fetch(`/api/sms/demo${qs}`, { cache: 'no-store' });
    if (!res.ok) return;
    const d = (await res.json()) as DemoData;
    setData(d);
    if (follow) setPhone(d.phone);
  }, [follow, phone]);

  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  // Scroll to the newest message when one arrives.
  useEffect(() => {
    const n = data?.messages.length ?? 0;
    if (n !== lastCount.current) {
      lastCount.current = n;
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [data]);

  const messages = data?.messages ?? [];
  const lastReceipt = [...messages].reverse().find((m) => m.type === 'receipt');
  const replyTarget = lastReceipt ?? messages[messages.length - 1];

  async function send(text: string) {
    if (!phone || !replyTarget || !text.trim()) return;
    setSending(true);
    setNotice(null);
    const res = await fetch('/api/sms/demo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone, sms_id: replyTarget.id, text }),
    });
    const d = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) return setNotice(d.error ?? 'পাঠানো যায়নি');
    setReply('');
    setNotice(d.complaint ? 'অভিযোগ নথিভুক্ত হয়েছে — অ্যাডমিন ড্যাশবোর্ডে লাল চিহ্ন দেখাবে' : 'উত্তর পাঠানো হয়েছে');
    load();
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      {/* Number picker */}
      <div className="flex w-full max-w-sm items-center gap-2">
        <select
          className="input"
          value={follow ? '__follow' : phone ?? ''}
          onChange={(e) => {
            if (e.target.value === '__follow') setFollow(true);
            else {
              setFollow(false);
              setPhone(e.target.value);
            }
          }}
          aria-label="ফোন নম্বর"
        >
          <option value="__follow">সর্বশেষ SMS পাওয়া নম্বর (স্বয়ংক্রিয়)</option>
          {data?.phones.map((p) => (
            <option key={p.phone} value={p.phone}>
              {p.phone}
            </option>
          ))}
        </select>
      </div>

      {/* Phone mockup */}
      <div className="w-full max-w-sm rounded-[2.5rem] border-[10px] border-slate-800 bg-slate-800 shadow-xl">
        <div className="flex h-7 items-center justify-center">
          <div className="h-1.5 w-20 rounded-full bg-slate-600" />
        </div>
        <div className="flex h-[560px] flex-col overflow-hidden rounded-[1.75rem] bg-slate-100">
          <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 font-bold text-white">স</div>
            <div className="leading-tight">
              <div className="font-semibold">SETU</div>
              <div className="text-xs text-slate-500">{phone ?? '—'}</div>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-4" aria-live="polite">
            {data === null && <p className="text-center text-sm text-slate-500">লোড হচ্ছে…</p>}
            {data !== null && messages.length === 0 && (
              <p className="mt-10 text-center text-sm text-slate-500">এখনো কোনো SMS নেই। ডাক্তার হিসেবে একটি প্রেসক্রিপশন পাঠান।</p>
            )}
            {messages.map((m) => (
              <div key={m.id} className="space-y-2">
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-[15px] leading-relaxed shadow-sm">
                  <Linkify text={m.body} />
                  <div className="mt-1 text-right text-[11px] text-slate-400">{fmtTime(m.sent_at)}</div>
                </div>
                {m.reply && (
                  <div className="ml-auto max-w-[70%] rounded-2xl rounded-tr-sm bg-brand-600 px-3.5 py-2 text-white shadow-sm">
                    {m.reply}
                    <div className="mt-0.5 text-right text-[11px] text-white/70">{m.replied_at && fmtTime(m.replied_at)}</div>
                  </div>
                )}
                {m.flagged && <div className="text-right text-xs font-semibold text-red-600">⚑ অভিযোগ হিসেবে চিহ্নিত</div>}
              </div>
            ))}
          </div>

          <form
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(reply);
            }}
          >
            <input
              className="min-h-[44px] flex-1 rounded-full border border-slate-300 px-4 text-base focus:border-brand-500 focus:outline-none"
              placeholder="উত্তর লিখুন…"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              disabled={!replyTarget}
              aria-label="উত্তর"
            />
            <button className="min-h-[44px] rounded-full bg-brand-600 px-4 font-semibold text-white disabled:opacity-50" disabled={sending || !reply.trim()}>
              পাঠান
            </button>
          </form>
        </div>
        <div className="h-6" />
      </div>

      <button
        className="btn-secondary border-red-300 text-red-700 hover:bg-red-50"
        disabled={sending || !lastReceipt}
        onClick={() => send('0')}
        title={lastReceipt ? undefined : 'আগে একটি রসিদ SMS আসতে হবে'}
      >
        “0” পাঠান (ওষুধ পাইনি)
      </button>
      {notice && <p className="rounded-xl bg-slate-100 px-4 py-2 text-center text-slate-700">{notice}</p>}
      <p className="text-sm text-slate-500">{bn(messages.length)}টি বার্তা</p>
    </div>
  );
}
