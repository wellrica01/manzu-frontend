# admin.manzu.ng

Same pattern as pharmacy.manzu.ng: one Next.js app, `proxy.js` maps the hostname to a portal.

| URL on admin.manzu.ng | Served from            |
|-----------------------|------------------------|
| `/`                   | `app/admin/dashboard`  |
| `/login`              | `app/admin-login`      |
| `/users`, `/orders`…  | `app/admin/users`, …   |
| `/admin/...`, `/admin-login` | 308 redirect to the clean URL |

On manzu.ng, www.manzu.ng and pharmacy.manzu.ng the admin paths return 404. localhost and preview URLs keep `/admin/...` for development.

## Session (app/admin/adminSession.js)
- Signs in at `POST /api/admin/auth/login` (the legacy `/api/auth/admin/login` is no longer used by the UI).
- Access token: 15 min, **memory only**. Refresh token: HttpOnly cookie, rotated by `/api/admin/auth/refresh`.
- 15 min idle sign-out, 8 h absolute (server-enforced).
- Refresh is single-flight per tab and serialised across tabs (Web Locks): the backend treats refresh-token reuse as theft and revokes the session.

## Deploy checklist
1. **API on the same site as the portal** (e.g. `api.manzu.ng`). The refresh cookie is `SameSite=Strict`; from `admin.manzu.ng` it is never sent to `*.onrender.com`.
2. Backend env: add `https://admin.manzu.ng` to `ALLOWED_ORIGINS`. Keep `NODE_ENV=production` (Secure cookie).
3. Frontend env: `NEXT_PUBLIC_API_URL=https://api.manzu.ng` (build-time), optional `NEXT_PUBLIC_ADMIN_HOST`.
4. DNS + hosting: add `admin.manzu.ng` as a domain on the same frontend project as pharmacy.manzu.ng.
5. After cutover: disable the legacy `POST /api/auth/admin/login` in the backend.
