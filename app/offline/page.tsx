export const metadata = { title: 'অফলাইন' };

/** Shown by the service worker when there is no network and the page is not cached. */
export default function Offline() {
  return (
    <div className="page max-w-md text-center">
      <h1 className="h1">ইন্টারনেট সংযোগ নেই</h1>
      <p className="mt-3 text-slate-600">সংযোগ ফিরে এলে আবার চেষ্টা করুন। প্রেসক্রিপশন যাচাইয়ের জন্য ইন্টারনেট প্রয়োজন।</p>
    </div>
  );
}
