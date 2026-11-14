'use client';

/** Paper fallback for patients without a phone. */
export default function PrintButton() {
  return (
    <button className="btn-secondary min-h-[56px]" onClick={() => window.print()}>
      প্রিন্ট করুন
    </button>
  );
}
