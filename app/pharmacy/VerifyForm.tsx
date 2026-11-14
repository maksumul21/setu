'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import QrScanner from '@/components/QrScanner';

/** Code + last-4 entry. Scanning a QR only fills the code; last-4 is always typed. */
export default function VerifyForm() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [last4, setLast4] = useState('');
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last4Ref = useRef<HTMLInputElement>(null);

  const onScanned = useCallback((c: string) => {
    setCode(c);
    setScanning(false);
    setTimeout(() => last4Ref.current?.focus(), 50);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch('/api/pharmacy/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, last4 }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      return setError(data.error ?? 'যাচাই ব্যর্থ');
    }
    router.push(`/pharmacy/rx/${data.id ?? 'not-found'}`);
  }

  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4);

  return (
    <form onSubmit={submit} className="card flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">প্রেসক্রিপশন কোড (৪ অঙ্ক)</span>
          <input
            className="input h-20 text-center font-mono text-5xl font-bold tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={code}
            onChange={(e) => {
              const v = digits(e.target.value);
              setCode(v);
              if (v.length === 4) last4Ref.current?.focus();
            }}
            autoFocus
            required
          />
        </label>
        <label className="block">
          <span className="label">রোগীর ফোন নম্বরের শেষ ৪ অঙ্ক</span>
          <input
            ref={last4Ref}
            className="input h-20 text-center font-mono text-5xl font-bold tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={last4}
            onChange={(e) => setLast4(digits(e.target.value))}
            required
          />
        </label>
      </div>
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
          {error}
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button className="btn-primary min-h-[56px] flex-1 text-lg" disabled={busy || code.length !== 4 || last4.length !== 4}>
          <Icon name="shield" className="h-6 w-6" />
          {busy ? 'যাচাই হচ্ছে…' : 'যাচাই করুন'}
        </button>
        <button type="button" className="btn-secondary min-h-[56px]" onClick={() => setScanning(true)}>
          <Icon name="qr" className="h-6 w-6" />
          QR স্ক্যান করুন
        </button>
      </div>
      {scanning && <QrScanner onCode={onScanned} onClose={() => setScanning(false)} />}
    </form>
  );
}
