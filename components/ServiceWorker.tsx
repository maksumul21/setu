'use client';

import { useEffect } from 'react';

/** Registers /sw.js in production builds only (a dev SW caches stale pages and confuses hot reload). */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('SW registration failed', e));
  }, []);
  return null;
}
