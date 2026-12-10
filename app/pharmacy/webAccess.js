// app/pharmacy/webAccess.js
// P-17: pages the web portal no longer offers. The server refuses these routes for a web token as well;
// this list only keeps the menu and the screens honest. Paths are the ones the sidebar uses (no /pharmacy prefix).

export const WEB_BLOCKED_PREFIXES = ['/analytics', '/payment', '/pos'];

export function normalizePharmacyPath(pathname = '') {
  const p = pathname.startsWith('/pharmacy') ? pathname.replace('/pharmacy', '') || '/dashboard' : pathname;
  return p.length > 1 ? p.replace(/\/+$/, '') : p;
}

export function isBlockedOnWeb(pathname) {
  const p = normalizePharmacyPath(pathname);
  return WEB_BLOCKED_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix + '/'));
}
