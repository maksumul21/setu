'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Header link that highlights when its section is active. */
export default function NavLink({ href, children, compact }: { href: string; children: React.ReactNode; compact?: boolean }) {
  const path = usePathname();
  // '/pharmacy' should not light up on '/pharmacy/stock' (which has its own tab).
  const active = path === href || (path.startsWith(href + '/') && !(href === '/pharmacy' && path.startsWith('/pharmacy/stock')));
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg font-medium transition ${
        compact ? 'min-h-[40px] px-3 text-sm' : 'min-h-[40px] px-3'
      } ${active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`}
    >
      {children}
    </Link>
  );
}
