import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { env } from '@/lib/env';
import PhoneSimulator from './PhoneSimulator';

export const metadata: Metadata = { title: 'ডেমো ফোন' };
export const dynamic = 'force-dynamic';

/** Shows every mock SMS live, as the patient's phone would. Only available in DEMO_MODE. */
export default function DemoPhone() {
  if (!env.demoMode) notFound();
  return (
    <div className="page flex flex-col items-center gap-4">
      <div className="text-center">
        <h1 className="h1">ডেমো ফোন</h1>
        <p className="mt-1 text-slate-600">রোগীর মোবাইলে যা যায় — প্রতি ২ সেকেন্ডে হালনাগাদ হয়</p>
      </div>
      <PhoneSimulator />
    </div>
  );
}
