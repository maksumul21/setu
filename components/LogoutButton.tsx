'use client';

import { Icon } from './Icon';

export default function LogoutButton() {
  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }
  return (
    <button onClick={logout} className="btn-ghost min-h-[40px] px-3 text-sm" aria-label="লগআউট">
      <Icon name="logout" />
      <span className="hidden sm:inline">লগআউট</span>
    </button>
  );
}
