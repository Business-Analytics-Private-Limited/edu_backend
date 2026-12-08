# ADR-0041: First production on one VPS with Docker Compose and Nginx

Status: Accepted
Date: 2026-12-08

Settles the hosting question left open in CLAUDE.md ("DigitalOcean or AWS") and the roadmap's Phase 7, for the pilot. Refines the checklist in `docs/guides/deployment.md`: secrets live in a root-only `deploy/.env` file instead of a hosting provider's secret manager, because a single VPS has none.

## Context

The owner chose an InterServer VPS ("4 Slices": 2 cores, 8 GB RAM, 160 GB SSD, root access) for the first production. The backend is a gateway and nine services with eight databases (ADR-0040); the frontend is two Next.js apps. Everything has to fit in 8 GB, stay simple for freshers to operate, and stay provider-neutral (any Ubuntu server works the same way).

## Decision

1. **Ubuntu 24.04 LTS, Docker Engine with Compose.** Everything runs from `deploy/docker-compose.prod.yml` in this repository: PostgreSQL 18, the one-off `migrate` step, the nine services, the gateway, and the web and admin apps built from the frontend repository (its `Dockerfile`, `APP=web|admin`, Next.js standalone output). The frontend repository is checked out next to this one.
2. **One PostgreSQL, one database per service** (as ADR-0040), not exposed outside Docker. The roles `edu_owner` and `edu_app` get production passwords from `deploy/.env` (`scripts/db-passwords.mjs`, run by `migrate` on every deploy).
3. **Memory limits per container** that add up to about 5.9 GB (PostgreSQL 1.5 GB; most services 320 MB, Attendance and Evaluation 448 MB; web 512 MB; admin 320 MB), with a Node.js heap limit inside each, plus 4 GB of swap. Measured at rest: about 0.7 GB in total.
4. **Nginx on the host, not in Docker**, with one Let's Encrypt certificate (certbot, webroot, automatic renewal) for three names: `app.` (web), `admin.` (super admin console), `api.` (gateway). Containers publish ports on 127.0.0.1 only, so the firewall (UFW: SSH, 80, 443) is the whole outside surface. Nginx **sets** `X-Forwarded-For` to the visitor's address (ADR-0028). Biometric devices reach `/iclock/` on the API name over plain HTTP too, because many devices can't do HTTPS.
5. **Secrets in `deploy/.env`** (chmod 600, never committed), made with random values by `deploy/scripts/new-env.sh`.
6. **Deploys with `deploy/scripts/deploy.sh`**: backup, pull `DEPLOY_BRANCH` (default `main`) in both repositories, build the images on the server one at a time, `docker compose up -d` (migrations run first), wait for `/api/v1/health`. Run by hand or by the manual GitHub Actions workflow "Deploy" over SSH.
7. **Backups every night** (`deploy/scripts/backup.sh`, cron): `pg_dump` of every `eduplatform_*` database, the roles, and the uploaded files together, kept 14 days, optionally copied off the server with rclone. `deploy/scripts/restore.sh` puts one back.

## Consequences

- One server is one point of failure: an off-server copy of the backups is required before real data arrives, and a restore must be tried once.
- A deploy restarts every container: one to two minutes of downtime, so deploys happen outside school hours.
- Images are built on the server (a few minutes, with the swap's help). When that gets slow, build them in GitHub Actions and push to a registry instead; the compose file only changes its `image:` lines.
- Moving to DigitalOcean, AWS or a bigger VPS is the same guide on a new server plus a restore.

## Alternatives considered

- **Nginx (or Caddy / Traefik) in Docker.** One more container to understand, and certificates inside a volume. Nginx from Ubuntu with certbot is what most guides and freshers know.
- **Managed PostgreSQL.** Not offered with this plan; costs more than the VPS. Possible later without code changes (`<SERVICE>_DATABASE_URL`).
- **Kubernetes / Docker Swarm.** Far beyond one server's needs.
