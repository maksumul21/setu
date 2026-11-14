'use client';

import { useEffect, useId, useRef, useState } from 'react';

/**
 * Camera QR scanner (html5-qrcode, loaded lazily so it doesn't weigh down other pages).
 * Calls onCode with the 4-digit code found in a Setu QR (".../p/1234") or a bare 4-digit QR.
 */
export default function QrScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const id = useId().replace(/:/g, '');
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    let scanner: import('html5-qrcode').Html5Qrcode | null = null;
    let cancelled = false;
    (async () => {
      const { Html5Qrcode } = await import('html5-qrcode');
      if (cancelled) return;
      scanner = new Html5Qrcode(`qr-${id}`, { verbose: false });
      try {
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (text) => {
            const code = text.match(/\/p\/(\d{4})(?:\D|$)/)?.[1] ?? (/^\d{4}$/.test(text.trim()) ? text.trim() : null);
            if (!code || done.current) return;
            done.current = true;
            scanner?.stop().catch(() => {});
            onCode(code);
          },
          () => {},
        );
      } catch {
        setError('ক্যামেরা চালু করা যায়নি। অনুমতি দিন অথবা কোড হাতে লিখুন।');
      }
    })();
    return () => {
      cancelled = true;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
  }, [id, onCode]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4" role="dialog" aria-label="QR স্ক্যান">
      <div className="w-full max-w-sm rounded-2xl bg-white p-4">
        <h2 className="mb-3 text-lg font-semibold">রোগীর QR কোড ক্যামেরার সামনে ধরুন</h2>
        <div id={`qr-${id}`} className="aspect-square w-full overflow-hidden rounded-xl bg-slate-100" />
        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-red-800">{error}</p>}
        <button className="btn-secondary mt-4 w-full" onClick={onClose}>
          বন্ধ করুন
        </button>
      </div>
    </div>
  );
}
