# Deployment: frontend and backend on separate domains

The frontend apps and the API are deployed independently, each on its own domain. The first production runs on one VPS with Docker Compose and Nginx (ADR-0041): follow [deploy-vps.md](deploy-vps.md) step by step. This page lists what any hosting needs.

## Example

| Domain | What runs there | Repository / folder |
|---|---|---|
| `app.example.com` | Web app for organization staff (and later parents, students) | `eduplatform-frontend/apps/web` |
| `admin.example.com` | Super admin console (optionally IP-restricted) | `eduplatform-frontend/apps/admin` |
| `api.example.com` | This API: the gateway, with the nine services on an internal network | `eduplatform-backend` (one image, `APP=<service>`; see `docker-compose.yml`) |

## Why it works across domains

- The frontends log in by calling `POST /auth/login` (or `/auth/super-admin/login`) from their Next.js server, keep the token in an `httpOnly` cookie on their own domain, and send it to the API as `Authorization: Bearer <token>`. The browser's JavaScript never sees the token.
- The API accepts the token from any caller, so it doesn't matter which domain calls it.
- Browser code that calls the API directly must be allowed in `CORS_ORIGINS`, e.g. `CORS_ORIGINS=https://app.example.com,https://admin.example.com`.

## Settings per environment (API)

| Setting | Example |
|---|---|
| `DATABASE_URL` | the `edu_app` connection; each service adds its name to the database (`…/eduplatform` → `…/eduplatform_students`), or set `STUDENTS_DATABASE_URL` etc. per service |
| `DIRECT_DATABASE_URL` | the `edu_owner` connection (migrations only), same rule |
| `INTERNAL_SECRET` | a long random value shared by the gateway and every service, never sent to a browser |
| `TENANT_URL` … `PORTAL_URL` | each service's internal address, e.g. `http://students:3104` |
| `JWT_SECRET` | a long random value, different per environment, from the host's secret manager |
| `JWT_EXPIRES_IN` | `8h` |
| `CORS_ORIGINS` | the frontend domains |
| `PORT` | given by the host |
| `STORAGE_DIR` | a folder on a persistent disk for uploaded documents, e.g. `/var/lib/eduplatform/storage` (ADR-0023) |
| `SECRETS_KEY` | a long random value (32+ characters) that encrypts two-step-login secrets; never change it (ADR-0028) |
| `TRUST_PROXY` | the web apps' server addresses, whose `X-Forwarded-For` (the visitor's address) the API believes, e.g. `10.0.0.5` (default `loopback`) |
| `API_PUBLIC_URL` | the API's public address, shown in the API docs, e.g. `https://api.example.com` |

## Checklist before the first deployment (Phase 7)

- HTTPS on every domain.
- Secrets from the hosting provider's secret manager. On a single VPS (ADR-0041): `deploy/.env`, readable only by the deploy user, never committed.
- Production database roles with strong passwords (not `infra/database/roles.sql`): `scripts/db-passwords.mjs` sets them from `EDU_OWNER_PASSWORD` / `EDU_APP_PASSWORD`.
- `npm run db:migrate` runs in the deploy pipeline before the new services start (it migrates every service's database).
- Only the gateway is public. Exception: biometric devices reach the Attendance service's `/iclock/...` directly (or through a path on the gateway's host that forwards there).
- An existing installation on the old single database is upgraded once with `scripts/split-database.mjs` (ADR-0040), after a backup.
- **Back up every service's database** (eight of them) and `STORAGE_DIR` together (`deploy/scripts/backup.sh`).
- Log in as the seeded super admin: the console makes you choose a new password at once. Then turn on **two-step login** (Account page).
- The web server in front of the web apps (nginx, ...) must **set** `X-Forwarded-For` to the visitor's address (`proxy_set_header X-Forwarded-For $remote_addr;`), not pass on what the browser sent; otherwise a visitor can pick their own address and dodge the per-address limit (ADR-0028).
- `STORAGE_DIR` on a persistent disk (not inside the app's folder that a new release replaces), readable only by the API's user.
- **Back up the database and `STORAGE_DIR` together** (the database points to the files; one without the other is incomplete).
- A request size limit of at least 6 MB in front of the API and the web app (document uploads are up to 5 MB).
- Consider multi-factor login and password reset by email before real users arrive.
