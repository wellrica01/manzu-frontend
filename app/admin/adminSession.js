// app/admin/adminSession.js
//
// Admin web session, built on the backend's /api/admin/auth/* flow:
//
//   * access token   15 minutes, kept IN MEMORY only (never localStorage / sessionStorage).
//   * refresh token  HttpOnly cookie (manzu_admin_rt, SameSite=Strict, Path=/api/admin/auth).
//                    This code never sees it; the browser sends it to /refresh and /logout.
//   * idle           15 minutes without activity ends the session (matches the server's IDLE_MS).
//   * absolute       8 hours from sign-in, enforced by the server; refresh cannot extend it.
//
// IMPORTANT: refresh tokens rotate, and the server treats REUSE of an old one as theft: it revokes the
// whole session and raises a critical alert. So two refreshes must never run with the same cookie.
// refresh() is single-flight inside a tab and serialised across tabs with the Web Locks API.
//
// The api.js files that used to read localStorage 'adminToken' now call getAdminToken(), which is
// synchronous, so no page had to change shape. The layout makes sure a token exists before any page renders.

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';
export const ADMIN_HOST = process.env.NEXT_PUBLIC_ADMIN_HOST || 'admin.manzu.ng';

export const IDLE_LIMIT_MS = 15 * 60 * 1000;
const REFRESH_MARGIN_MS = 90 * 1000; // refresh when less than this is left on the access token
const MESSAGE_KEY = 'adminAuthMessage';

const hasWindow = () => typeof window !== 'undefined';

let accessToken = null;
let accessExpiresAt = 0;
let adminInfo = null;
let refreshInFlight = null;
let refreshTimer = null;
let lastActivityAt = Date.now();

/* ---------- paths (host-aware: on admin.manzu.ng the pages live at /login, /dashboard, ...) ---------- */

export function onAdminHost() {
  return hasWindow() && window.location.hostname === ADMIN_HOST;
}
export const loginPath = () => (onAdminHost() ? '/login' : '/admin-login');
export const dashboardPath = () => (onAdminHost() ? '/dashboard' : '/admin/dashboard');
export const securityPath = () => (onAdminHost() ? '/security' : '/admin/security');

/* ---------- token access ---------- */

/** Synchronous, for the existing api.js files. Null when signed out or the token has run out. */
export function getAdminToken() {
  if (!accessToken) return null;
  if (Date.now() >= accessExpiresAt) return null;
  return accessToken;
}

export function getAdminInfo() {
  return adminInfo;
}

function setSession(token, expiresInSeconds, admin) {
  accessToken = token;
  accessExpiresAt = Date.now() + (Number(expiresInSeconds) || 15 * 60) * 1000;
  if (admin) adminInfo = admin;
  scheduleRefresh();
}

function clearSession() {
  accessToken = null;
  accessExpiresAt = 0;
  adminInfo = null;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}

/* ---------- activity / idle ---------- */

export function touchAdminActivity() {
  lastActivityAt = Date.now();
}
export function isIdle(now = Date.now()) {
  return now - lastActivityAt >= IDLE_LIMIT_MS;
}

/* ---------- refresh ---------- */

async function callRefresh() {
  const res = await fetch(`${API_BASE}/api/admin/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const err = new Error('Session ended');
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  if (!data || !data.token) throw new Error('Malformed refresh response');
  setSession(data.token, data.expiresIn);
}

/** One refresh at a time: in this tab (promise) and across tabs (Web Lock). */
export function refreshAdminSession() {
  if (refreshInFlight) return refreshInFlight;
  const run = () => callRefresh();
  const locked =
    hasWindow() && navigator.locks && typeof navigator.locks.request === 'function'
      ? navigator.locks.request('manzu-admin-refresh', run)
      : run();
  refreshInFlight = Promise.resolve(locked).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

function scheduleRefresh() {
  if (!hasWindow()) return;
  if (refreshTimer) clearTimeout(refreshTimer);
  const wait = Math.max(5000, accessExpiresAt - Date.now() - REFRESH_MARGIN_MS);
  refreshTimer = setTimeout(async () => {
    // Do not keep an abandoned tab alive: the server's idle rule is 15 minutes.
    if (isIdle()) return endAdminSession('idle');
    try {
      await refreshAdminSession();
    } catch {
      endAdminSession('expired');
    }
  }, wait);
}

/** Call when the tab becomes visible again (laptop sleep stops timers). */
export async function ensureFreshToken() {
  if (!hasWindow()) return false;
  if (isIdle()) {
    endAdminSession('idle');
    return false;
  }
  if (accessToken && accessExpiresAt - Date.now() > REFRESH_MARGIN_MS) return true;
  try {
    await refreshAdminSession();
    return true;
  } catch {
    endAdminSession('expired');
    return false;
  }
}

/* ---------- sign in / bootstrap / sign out ---------- */

async function postJson(path, body, { token, stepUpToken } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    credentials: 'include', // so the browser accepts the refresh cookie
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(stepUpToken ? { 'X-Step-Up': stepUpToken } : {}),
    },
    body: JSON.stringify(body || {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON error body */
  }
  if (!res.ok) {
    const retry = res.headers.get('Retry-After');
    const err = new Error(
      res.status === 429
        ? `Too many attempts. Try again in ${retry ? Math.max(1, Math.ceil(Number(retry) / 60)) + ' minute(s)' : 'a few minutes'}.`
        : (data && (data.message || data.error)) || 'Request failed'
    );
    err.status = res.status;
    err.code = data && data.error;
    err.details = data && data.details;
    throw err;
  }
  return data;
}

/**
 * Step 1 of sign-in. Resolves to either
 *   { mfaRequired: true, challengeToken }   -> ask for the authenticator code, then completeAdminMfa()
 *   { admin }                               -> signed in (an account with no MFA yet, while MFA is not enforced)
 */
export async function signInAdmin({ email, password }) {
  const data = await postJson('/api/admin/auth/login', { email: String(email).trim().toLowerCase(), password });
  if (data.mfaRequired) return { mfaRequired: true, challengeToken: data.challengeToken };
  lastActivityAt = Date.now();
  setSession(data.token, data.expiresIn, data.admin);
  return { admin: data.admin, recoveryReviewRequired: Boolean(data.recoveryReviewRequired) };
}

/** Step 2: the six-digit code (or a recovery code). Starts the session. */
export async function completeAdminMfa({ challengeToken, code }) {
  const data = await postJson('/api/admin/auth/mfa', { challengeToken, code: String(code).trim() });
  lastActivityAt = Date.now();
  setSession(data.token, data.expiresIn, data.admin);
  return { admin: data.admin, recoveryReviewRequired: Boolean(data.recoveryReviewRequired) };
}

/**
 * T3 step-up: exchange a FRESH authenticator code for a five-minute token that is good for exactly
 * one request (the method, path and body given here), then send it as the X-Step-Up header.
 */
export async function requestStepUp({ code, scope, method, path, body }) {
  const data = await postJson('/api/admin/auth/step-up', { code: String(code).trim(), scope, method, path, body }, { token: getAdminToken() });
  return data.stepUpToken;
}

/** An authenticated call to the admin sign-in security routes (password, recovery codes). */
export async function adminAuthPost(path, body, stepUpToken) {
  return postJson(path, body, { token: getAdminToken(), stepUpToken });
}

export async function fetchAdminSecurity() {
  const res = await fetch(`${API_BASE}/api/admin/auth/security`, {
    credentials: 'include',
    headers: { Authorization: `Bearer ${getAdminToken()}` },
  });
  if (!res.ok) throw new Error('Could not load security settings');
  return res.json();
}

/** Invitation / enrolment flow (public: the single-use link token in the BODY is the credential). */
export const invitationApi = {
  inspect: (token) => postJson('/api/admin/invitations/inspect', { token }),
  setPassword: (token, password) => postJson('/api/admin/invitations/password', { token, password }),
  beginMfa: (token) => postJson('/api/admin/invitations/mfa/begin', { token }),
  complete: (token, code) => postJson('/api/admin/invitations/complete', { token, code: String(code).trim() }),
};

/** Layout calls this once. A reload loses the in-memory token, so the cookie is exchanged for a new one. */
export async function bootstrapAdminSession() {
  if (getAdminToken()) return true;
  try {
    await refreshAdminSession();
    return true;
  } catch {
    return false;
  }
}

export async function endAdminSession(reason) {
  const hadSession = Boolean(accessToken) || reason === 'manual';
  clearSession();
  if (!hasWindow()) return;
  try {
    // Revokes the session server-side and clears the cookie. Idempotent.
    await fetch(`${API_BASE}/api/admin/auth/logout`, { method: 'POST', credentials: 'include' });
  } catch {
    /* offline: the cookie still expires by itself */
  }
  try {
    const messages = {
      idle: 'You were signed out after 15 minutes of inactivity.',
      expired: 'Your session has ended. Please sign in again.',
    };
    if (messages[reason] && hadSession) sessionStorage.setItem(MESSAGE_KEY, messages[reason]);
  } catch {
    /* storage blocked */
  }
  window.location.replace(loginPath());
}

/** Login page reads and clears the reason the person was sent back. */
export function takeAdminAuthMessage() {
  if (!hasWindow()) return null;
  try {
    const m = sessionStorage.getItem(MESSAGE_KEY);
    if (m) sessionStorage.removeItem(MESSAGE_KEY);
    return m;
  } catch {
    return null;
  }
}
