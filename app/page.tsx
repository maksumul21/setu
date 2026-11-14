import Link from 'next/link';
import { Icon } from '@/components/Icon';

/** Landing page — minimal in Phase 1; the full "3 problems / 6 steps" version comes in Phase 5. */
export default function Home() {
  return (
    <div className="page flex flex-col items-start gap-6 py-12">
      <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">ই-হেলথ হ্যাকাথন ২০২৬</span>
      <h1 className="text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
        সেতু — ডাক্তার থেকে ফার্মেসি পর্যন্ত
        <br />
        <span className="text-brand-700">নিরাপদ ডিজিটাল প্রেসক্রিপশন</span>
      </h1>
      <p className="max-w-2xl text-lg text-slate-600">
        ডাক্তার মুখে বলেন বা ছবি তোলেন, রোগী SMS-এ কোড পান, ফার্মেসি কোড যাচাই করে ওষুধ দেয় — আর বিনামূল্যের সরকারি ওষুধের প্রতিটি
        বড়ির হিসাব থাকে।
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/login" className="btn-primary">
          <Icon name="shield" />
          ডেমো দেখুন
        </Link>
        <Link href="/demo/phone" className="btn-secondary">
          <Icon name="phone" />
          ডেমো ফোন
        </Link>
      </div>
    </div>
  );
}
