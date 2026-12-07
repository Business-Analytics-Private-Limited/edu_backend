# ADR-0040: Split the backend into services now; tenant sharding next

Status: Accepted
Date: 2026-12-04

Carries out ADR-0024 except its sharding (decision 2), which stays accepted and comes next. Changes the order of ADR-0038: the owner asked for the services before the importer and the pilot. Supersedes ADR-0015's "one NestJS app, one database" and ADR-0012's "no Docker" (Docker is now one way to run it; `npm run dev` without Docker still works). Everything else in ADR-0015 applies inside each service.

## Context

The backend was one NestJS app with one PostgreSQL database. On 2026-12-04 the owner asked for every part of it to become a microservice, with complete code and unit tests for every scenario, keeping tenant isolation, the API contract and green CI. Asked to choose, the owner picked "services now, sharding next": a gateway plus one service per area, each with its own database, unit tests with at least 80 % coverage enforced in CI; organizations spread over several databases later.

## Decision

1. **One repository, NestJS monorepo mode** (ADR-0024 decision 5). Services in `apps/<service>/`, shared code in `libs/common` (imported as `@app/common/...`). One `package.json`, one `node_modules`, one build (`nest build` builds them all into `dist/apps/<service>`).

2. **The services**, each a plain NestJS app with the same layout (`src/app.module.ts`, `src/app.ts`, `src/main.ts`, `src/modules/<feature>/`, `prisma/`):

   | Service | Port | Database | Keeps |
   |---|---|---|---|
   | gateway | 3000 | none | the only public address; routes, login check, joined API docs, platform health |
   | tenant | 3101 | `eduplatform_tenant` | organizations, their settings and modules; the super admin's organization screens |
   | identity | 3102 | `eduplatform_identity` | login, sessions, super admins, staff users, roles and permissions, portal logins, password reset |
   | academic | 3103 | `eduplatform_academic` | branches, branch groups, academic years, structure, subjects, chapters, holidays |
   | students | 3104 | `eduplatform_students` | students, guardians, placements, imports, promotion, documents, portal access |
   | attendance | 3105 | `eduplatform_attendance` | everything in ADR-0039, with the biometric device adapters |
   | evaluation | 3106 | `eduplatform_evaluation` | exams, marks, grading, report cards |
   | files | 3107 | `eduplatform_files` | stored files (bytes in `STORAGE_DIR`) |
   | audit | 3108 | `eduplatform_audit` | the audit log of every organization and of the platform |
   | portal | 3109 | none | what parents and students see, put together from the other services |

   Reports stay with the service whose data they show (attendance reports in Attendance, results and overviews in Evaluation): a separate reports service would have to copy every other service's data.

3. **Each service has its own database** (ADR-0024 decision 1). No service reads another's tables; ids of other services' records are plain ids without foreign keys. Every table with `organization_id` keeps the row-security policy (the first migration of every service ends with `infra/database/service-footer.sql`), and services still run queries inside `forOrganization` / `forAllOrganizations` (`libs/common/src/prisma/organization-scope.ts`). The database's name is the base name plus the service (`DATABASE_URL=…/eduplatform` → `…/eduplatform_students`), or `<SERVICE>_DATABASE_URL` when set.

4. **The gateway checks the login once.** It asks Identity who a token belongs to (cached for `CALLER_CACHE_SECONDS`), signs the answer with `INTERNAL_SECRET` into the `x-edu-context` header and forwards the request. Each service reads that header (`CallerGuard`) and applies the same access decorators as before (`AccessGuard`). Requests from outside can't carry the header: the gateway drops it.

5. **The gateway learns the routes from the services' Swagger documents**, so a new endpoint needs no gateway change. Two services may not answer the same route (checked at start). The joined document is at `/api/docs`, as before.

6. **Services call each other over HTTP** with typed clients in `libs/common/src/clients` (`StudentsClient`, `AcademicClient`, …). A call is made for the person (`as: user`: the other service applies their permissions) or as the service itself. Errors pass through with their status and message, so the API answers exactly as before. Internal endpoints live under `/internal/...`, are marked `@InternalOnly()`, are left out of the documents, and the gateway never sends requests there.

7. **Events go through an outbox** (ADR-0006): a service writes the event in the same transaction as the change (`publishEvent`), a relay posts it to each listener's `/internal/events` until accepted. Listeners are listed in `libs/common/src/events/subscriptions.ts`; handlers must be safe to repeat. Used for audit entries (`audit.entry` → Audit) and removing portal logins (`portal.logins.remove` → Identity). A broker (RabbitMQ) can replace the HTTP delivery later without changing the services' code.

8. **The API stays the same** (ADR-0024 decision 7): same URLs, bodies and answers, so the frontend doesn't change. The 198 end-to-end tests start every service and the gateway in one process (`test/platform.ts`) and pass after every step of the split.

9. **Health and logs.** Every service answers `GET /api/v1/health` (its database too); the gateway's `/api/v1/health` asks all of them and answers 503 when one is down. Every service logs one line per request with the gateway's request id, so a request can be followed across services.

10. **Running it.**
    - `npm run dev`: every service and the gateway on your machine, each restarting on save, with your local PostgreSQL.
    - `docker compose up --build`: PostgreSQL, a one-off `migrate` container (roles, databases, migrations, seeds), every service and the gateway, from one image (`APP` picks the service).
    - Biometric devices call the Attendance service directly (`/iclock/...`), so it is published too.

11. **Upgrading an existing installation**: `scripts/split-database.mjs` copies every row of the old single database (at migration `20261203090000_attendance_module`) into the new service databases, table by table, values as text (dates, enums, arrays and JSON arrive unchanged). It is safe to run again and lists old tables whose rows went nowhere. The old root `prisma/` folder is gone.

12. **Unit tests per service, at least 80 % coverage**, enforced by `npm run test:cov` in CI, besides the end-to-end tests. Each service also keeps its audit-coverage test (every method that writes logs).

## Consequences

- A service can be deployed, scaled and restarted on its own; a fault in one (e.g. Evaluation's PDFs) no longer takes down login.
- More moving parts: nine databases to migrate and back up, `INTERNAL_SECRET` to share, and calls between services that can fail (they answer 503 "try again"). `npm run db:migrate` migrates all of them.
- Some screens now need several calls (the portal's profile reads Students, Academic and Tenant). Fine at today's size; copies fed by events can replace calls that become hot.
- Next: tenant sharding (ADR-0024 decision 2, with a load test), then a broker for events if the HTTP relay becomes a bottleneck.

## Alternatives considered

- **Keep one app until after the pilot (ADR-0038).** The owner chose to split now.
- **A separate reports service.** Would need copies of every other service's data; reports stay with their data.
- **Sharding at the same time.** Two big changes at once would make a failure hard to trace; sharding comes next, service by service.
