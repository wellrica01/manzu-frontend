// app/pharmacy/tokenStore.js
// P-17: where the web portal keeps its login token.
//
// sessionStorage, not localStorage: the token dies when the tab closes, and it is not shared with other tabs.
// It also expires: 8 hours after sign-in at the latest, and after 30 minutes without use.
// There is no refresh token in the browser, so an expired session means signing in again.
//
// Note: any script on the page can still read sessionStorage. The real protection is on the server:
// a web token can only reach the routes on the web list (see manzu-backend web-client.js).

const TOKEN_KEY = 'pharmacyToken';
const META_KEY = 'pharmacyTokenMeta';
export const ABSOLUTE_LIFETIME_MS = 8 * 60 * 60 * 1000;
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

const hasWindow = () => typeof window !== 'undefined';

function readMeta() {
  try {
    const raw = window.sessionStorage.getItem(META_KEY);
    const meta = raw ? JSON.parse(raw) : null;
    return meta && Number.isFinite(meta.issuedAt) && Number.isFinite(meta.lastActiveAt) ? meta : null;
  } catch {
    return null;
  }
}

/** Pure, so it can be tested: is this session still valid at `now`? */
export function sessionState(meta, now = Date.now()) {
  if (!meta) return 'missing';
  if (now - meta.issuedAt >= ABSOLUTE_LIFETIME_MS) return 'expired';
  if (now - meta.lastActiveAt >= IDLE_TIMEOUT_MS) return 'idle';
  return 'ok';
}

export function clearPharmacyToken() {
  if (!hasWindow()) return;
  try {
    window.sessionStorage.removeItem(TOKEN_KEY);
    window.sessionStorage.removeItem(META_KEY);
    // Older builds kept the token here. Remove it so it never lingers.
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage can be blocked; nothing to clear */
  }
}

export function setPharmacyToken(token) {
  if (!hasWindow()) return;
  if (!token) {
    clearPharmacyToken();
    return;
  }
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    const now = Date.now();
    window.sessionStorage.setItem(TOKEN_KEY, token);
    window.sessionStorage.setItem(META_KEY, JSON.stringify({ issuedAt: now, lastActiveAt: now }));
  } catch {
    /* storage blocked: the person will be asked to sign in again */
  }
}

/** Returns the token, or null when there is none or the session has expired (and clears it). */
export function getPharmacyToken() {
  if (!hasWindow()) return null;
  try {
    // One-time clean up of the old location.
    if (window.localStorage.getItem(TOKEN_KEY)) window.localStorage.removeItem(TOKEN_KEY);
    const token = window.sessionStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    if (sessionState(readMeta()) !== 'ok') {
      clearPharmacyToken();
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

/** Why the session ended, for the message on the login page. Null when it is still fine. */
export function sessionEndReason() {
  if (!hasWindow()) return null;
  try {
    if (!window.sessionStorage.getItem(TOKEN_KEY)) return null;
    const state = sessionState(readMeta());
    return state === 'ok' ? null : state === 'idle' ? 'You were signed out after 30 minutes of inactivity.' : 'Your session has ended. Please sign in again.';
  } catch {
    return null;
  }
}

/** Call on real activity (click, key press). Cheap: one small write, at most every 15 seconds. */
let lastTouch = 0;
export function touchPharmacySession() {
  if (!hasWindow()) return;
  const now = Date.now();
  if (now - lastTouch < 15000) return;
  lastTouch = now;
  try {
    const meta = readMeta();
    if (!meta || sessionState(meta, now) !== 'ok') return;
    window.sessionStorage.setItem(META_KEY, JSON.stringify({ ...meta, lastActiveAt: now }));
  } catch {
    /* ignore */
  }
}
