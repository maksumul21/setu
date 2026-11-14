/**
 * Role-based route protection. Pages under /doctor, /pharmacy and /admin require a valid
 * session with an allowed role. API routes re-check the session themselves (see lib/auth.ts),
 * so this middleware is a UX guard, not the only line of defence.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, rolesFor, verifySession } from '@/lib/session';
import { ROLE_HOME } from '@/lib/types';

export async function middleware(req: NextRequest) {
  const allowed = rolesFor(req.nextUrl.pathname);
  if (!allowed) return NextResponse.next();

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (!allowed.includes(session.role)) {
    // Logged in but wrong role → send to their own home instead of an error page.
    const url = req.nextUrl.clone();
    url.pathname = ROLE_HOME[session.role];
    url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/doctor/:path*', '/pharmacy/:path*', '/admin/:path*'],
};
