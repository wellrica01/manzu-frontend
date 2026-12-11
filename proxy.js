import { NextResponse } from 'next/server';

// One Next.js app serves three audiences, split by hostname:
//
//   manzu.ng / www.manzu.ng   -> public storefront        (app/(main), cart, checkout, ...)
//   pharmacy.manzu.ng         -> pharmacy portal          (app/pharmacy/...)
//   admin.manzu.ng            -> admin portal             (app/admin/..., app/admin-login)
//
// The portals keep their folders; the hostname decides which one a clean URL maps to.

const PHARMACY_HOST = 'pharmacy.manzu.ng';
const ADMIN_HOST = process.env.NEXT_PUBLIC_ADMIN_HOST || 'admin.manzu.ng';

// Hosts where the admin portal must NOT be reachable. Anything else (localhost, preview URLs)
// keeps the /admin and /admin-login paths so development still works.
const PUBLIC_HOSTS = new Set(['manzu.ng', 'www.manzu.ng', PHARMACY_HOST]);

function cleanHost(request) {
  // Host can carry a port (":3000"); compare on the name only.
  return (request.headers.get('host') || '').toLowerCase().split(':')[0];
}

function notFound(request) {
  // Same response a non-existent page gives, so the admin portal is not even confirmed to exist here.
  return NextResponse.rewrite(new URL('/__not-found__', request.url));
}

export function proxy(request) {
  const url = request.nextUrl;
  const host = cleanHost(request);
  const path = url.pathname;

  /* ---------------- admin.manzu.ng ---------------- */
  if (host === ADMIN_HOST) {
    // Files in /public (images, /data/*.json, ...) are served as they are, not mapped into /admin.
    if (/\.[a-z0-9]+$/i.test(path)) return NextResponse.next();

    // Old and in-app links use /admin/... (and /admin-login). Send them to the clean URL.
    if (path === '/admin-login' || path.startsWith('/admin-login/')) {
      return NextResponse.redirect(new URL('/login', request.url), 308);
    }
    if (path === '/admin-accept' || path.startsWith('/admin-accept/')) {
      return NextResponse.redirect(new URL('/accept', request.url), 308);
    }
    if (path === '/admin' || path.startsWith('/admin/')) {
      const clean = path.replace(/^\/admin/, '') || '/dashboard';
      return NextResponse.redirect(new URL(clean + url.search, request.url), 308);
    }
    // Never serve the storefront or the pharmacy portal from the admin host.
    if (path === '/pharmacy' || path.startsWith('/pharmacy/')) return notFound(request);

    if (path === '/') return NextResponse.rewrite(new URL('/admin/dashboard', request.url));
    if (path === '/login') return NextResponse.rewrite(new URL('/admin-login', request.url));
    // Invitation / first-enrolment link (A-03c). Lives outside app/admin so the signed-in guard does not wrap it.
    if (path === '/accept') return NextResponse.rewrite(new URL('/admin-accept', request.url));
    return NextResponse.rewrite(new URL(`/admin${path}`, request.url));
  }

  /* ---------------- pharmacy.manzu.ng (unchanged behaviour) ---------------- */
  if (host === PHARMACY_HOST) {
    // The admin portal is not served here.
    if (path === '/admin' || path.startsWith('/admin/') || path.startsWith('/admin-login') || path.startsWith('/admin-accept')) {
      return notFound(request);
    }
    // Handle the Root: pharmacy.manzu.ng/ -> pharmacy/dashboard
    if (path === '/') return NextResponse.rewrite(new URL('/pharmacy/dashboard', request.url));
    // Handle all other paths
    return NextResponse.rewrite(new URL(`/pharmacy${path}`, request.url));
  }

  /* ---------------- public hosts: keep the admin portal off them ---------------- */
  if (PUBLIC_HOSTS.has(host)) {
    if (path === '/admin' || path.startsWith('/admin/') || path.startsWith('/admin-login') || path.startsWith('/admin-accept')) {
      return notFound(request);
    }
  }

  return NextResponse.next();
}

// Keep the config exactly as it was
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
