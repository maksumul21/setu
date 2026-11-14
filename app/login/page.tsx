import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { env } from '@/lib/env';
import { ROLE_HOME } from '@/lib/types';
import LoginForm from './LoginForm';

export const metadata: Metadata = { title: 'লগইন' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: { next?: string } }) {
  const session = await getSession();
  if (session) redirect(ROLE_HOME[session.role]);

  // Only allow internal redirects after login.
  const next = searchParams.next?.startsWith('/') && !searchParams.next.startsWith('//') ? searchParams.next : null;

  return (
    <div className="page flex max-w-md flex-col gap-6">
      <div>
        <h1 className="h1">সেতুতে প্রবেশ করুন</h1>
        <p className="mt-1 text-slate-600">ডাক্তার, ফার্মাসিস্ট ও অ্যাডমিনদের জন্য</p>
      </div>
      <LoginForm demoMode={env.demoMode} otpEnabled={Boolean(env.supabaseUrl && env.supabaseAnonKey)} next={next} />
    </div>
  );
}
