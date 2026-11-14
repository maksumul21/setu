import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { getFacility } from '@/lib/db';
import { ROLE_LABEL_BN, type Role } from '@/lib/types';
import { Icon, type IconName } from './Icon';
import LogoutButton from './LogoutButton';
import NavLink from './NavLink';

type NavItem = { href: string; label: string; icon: IconName };

/** Navigation per role. Admin sees all areas so they can demo every screen. */
const NAV: Record<Role, NavItem[]> = {
  doctor: [{ href: '/doctor', label: 'রোগী', icon: 'stethoscope' }],
  pharmacist: [
    { href: '/pharmacy', label: 'যাচাই', icon: 'qr' },
    { href: '/pharmacy/stock', label: 'স্টক', icon: 'box' },
  ],
  admin: [
    { href: '/admin', label: 'ড্যাশবোর্ড', icon: 'chart' },
    { href: '/doctor', label: 'ডাক্তার', icon: 'stethoscope' },
    { href: '/pharmacy', label: 'ফার্মেসি', icon: 'pill' },
  ],
};

export default async function AppHeader() {
  const session = await getSession();
  const facility = session ? await getFacility(session.facility_id) : null;
  const items = session ? NAV[session.role] : [];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 text-xl font-bold text-brand-700">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon.svg" alt="" className="h-9 w-9" />
          সেতু
        </Link>

        <nav className="ml-2 hidden items-center gap-1 sm:flex" aria-label="প্রধান মেনু">
          {items.map((i) => (
            <NavLink key={i.href} href={i.href}>
              <Icon name={i.icon} />
              {i.label}
            </NavLink>
          ))}
          <NavLink href="/demo/phone">
            <Icon name="phone" />
            ডেমো ফোন
          </NavLink>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {session ? (
            <>
              <div className="hidden text-right leading-tight md:block">
                <div className="text-sm font-semibold text-slate-800">{session.name}</div>
                <div className="text-xs text-slate-500">
                  {ROLE_LABEL_BN[session.role]}
                  {facility ? ` · ${facility.name}` : ''}
                </div>
              </div>
              <LogoutButton />
            </>
          ) : (
            <Link href="/login" className="btn-primary min-h-[40px] px-4 text-sm">
              লগইন
            </Link>
          )}
        </div>
      </div>

      {/* Mobile bottom-style tab row */}
      {session && (
        <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-2 py-1 sm:hidden" aria-label="প্রধান মেনু">
          {items.map((i) => (
            <NavLink key={i.href} href={i.href} compact>
              <Icon name={i.icon} />
              {i.label}
            </NavLink>
          ))}
          <NavLink href="/demo/phone" compact>
            <Icon name="phone" />
            ডেমো ফোন
          </NavLink>
        </nav>
      )}
    </header>
  );
}
