import Link from 'next/link';
import { Icon, type IconName } from '@/components/Icon';

const PROBLEMS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'shield',
    title: 'জাল ও বারবার ব্যবহৃত প্রেসক্রিপশন',
    body: 'কাগজের প্রেসক্রিপশন ফটোকপি করে বা ঘষামাজা করে একাধিকবার ওষুধ তোলা যায়। কেউ ধরতে পারে না।',
  },
  {
    icon: 'pill',
    title: 'প্রেসক্রিপশন ছাড়া অ্যান্টিবায়োটিক',
    body: 'অপ্রয়োজনীয় অ্যান্টিবায়োটিক অ্যান্টিমাইক্রোবিয়াল রেজিস্ট্যান্স বাড়ায় — ভবিষ্যতে সাধারণ সংক্রমণও সারবে না।',
  },
  {
    icon: 'box',
    title: 'বিনামূল্যের সরকারি ওষুধ চুরি',
    body: 'রোগী ওষুধ না পেলেও খাতায় "দেওয়া হয়েছে" লেখা থাকে। স্টক আর বিতরণের হিসাব মেলানো কঠিন।',
  },
];

const STEPS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'mic', title: 'ডাক্তার বলেন বা ছবি তোলেন', body: 'বাংলা-ইংরেজি মিশিয়ে বললেই চলে' },
  { icon: 'check', title: 'AI খসড়া, ডাক্তার যাচাই করেন', body: 'অ্যান্টিবায়োটিক ও ওষুধের মিথস্ক্রিয়ায় সতর্কতা' },
  { icon: 'sms', title: 'রোগী SMS-এ কোড পান', body: '৪ অঙ্কের কোড ও QR — বাটন ফোনেও চলে' },
  { icon: 'qr', title: 'ফার্মেসি কোড যাচাই করে', body: 'কোড + ফোনের শেষ ৪ অঙ্ক — একবারই ব্যবহারযোগ্য' },
  { icon: 'pill', title: 'ওষুধ দেওয়া ও রসিদ SMS', body: 'রোগী জানেন ঠিক কী পেলেন; না পেলে "0" লিখে উত্তর' },
  { icon: 'chart', title: 'অ্যাডমিন ড্যাশবোর্ডে সতর্কতা', body: 'চুরির সন্দেহ, কম স্টক, অ্যান্টিবায়োটিক হার' },
];

export default function Home() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="border-b border-slate-100 bg-gradient-to-b from-brand-50/60 to-white">
        <div className="page flex flex-col items-start gap-6 py-12 sm:py-16">
          <span className="rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-800">জাতীয় ই-হেলথ হ্যাকাথন ২০২৬</span>
          <h1 className="text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
            সেতু — ডাক্তার থেকে ফার্মেসি পর্যন্ত
            <br />
            <span className="text-brand-700">নিরাপদ ডিজিটাল প্রেসক্রিপশন</span>
          </h1>
          <p className="max-w-2xl text-lg text-slate-600">
            ডাক্তার মুখে বলেন বা ছবি তোলেন, রোগী SMS-এ কোড পান, ফার্মেসি কোড যাচাই করে ওষুধ দেয় — আর বিনামূল্যের সরকারি ওষুধের
            প্রতিটি বড়ির হিসাব থাকে।
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="btn-primary min-h-[56px] px-6 text-lg">
              ডেমো দেখুন →
            </Link>
            <Link href="/demo/phone" className="btn-secondary min-h-[56px]">
              <Icon name="phone" />
              রোগীর ফোন (ডেমো)
            </Link>
          </div>
        </div>
      </section>

      {/* Problems */}
      <section className="page py-12">
        <h2 className="text-2xl font-bold text-slate-900">যে তিনটি সমস্যার সমাধান</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {PROBLEMS.map((p) => (
            <div key={p.title} className="card">
              <span className="inline-flex rounded-xl bg-red-50 p-2.5 text-red-600">
                <Icon name={p.icon} className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-lg font-semibold text-slate-900">{p.title}</h3>
              <p className="mt-1 text-slate-600">{p.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-slate-100 bg-slate-50/60">
        <div className="page py-12">
          <h2 className="text-2xl font-bold text-slate-900">কীভাবে কাজ করে</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card flex gap-4">
                <div className="flex shrink-0 flex-col items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                    {(i + 1).toLocaleString('bn-BD')}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-brand-700">
                    <Icon name={s.icon} className="h-5 w-5" />
                    <h3 className="font-semibold text-slate-900">{s.title}</h3>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Footer CTA */}
      <section className="page flex flex-col items-center gap-4 py-12 text-center">
        <h2 className="text-2xl font-bold text-slate-900">২ মিনিটে পুরো প্রবাহ দেখুন</h2>
        <p className="max-w-xl text-slate-600">
          কোনো API কী ছাড়াই ডেমো চলে। ডাক্তার, ফার্মাসিস্ট ও অ্যাডমিন — তিন ভূমিকায় এক ক্লিকে ঢুকুন। FHIR R4 এক্সপোর্ট সহ।
        </p>
        <Link href="/login" className="btn-primary min-h-[56px] px-6 text-lg">
          ডেমো দেখুন →
        </Link>
      </section>
    </div>
  );
}
