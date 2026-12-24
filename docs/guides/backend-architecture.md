# The backend after the move to services (ADR-0040)

This guide explains how the backend is built **today**: one gateway and nine services, each with its own database. Read it after the README and before you change code. The decision and its reasons are in [ADR-0040](../adr/0040-services-now-sharding-next.md); every endpoint, with a real sample answer, is in [docs/api](../api/README.md).

**What did not change.** The API is the same: same paths, same request bodies, same answers, same permissions. The web app and the super admin console call only the gateway on port 3000, as before, so the frontend needed no change.

## 1. The big picture

```
 Web app (3001) / Admin console (3003) / Postman / biometric devices
                           │  https://…/api/v1/…   (Authorization: Bearer <token>)
                           ▼
                ┌─────────────────────┐
                │  GATEWAY  :3000     │  routes each request, checks the login once,
                │  apps/gateway       │  joins every service's Swagger at /api/docs
                └──────────┬──────────┘
     ┌──────────┬──────────┼──────────┬───────────┬────────────┬─────────┬────────┬────────┐
     ▼          ▼          ▼          ▼           ▼            ▼         ▼        ▼        ▼
  tenant    identity   academic   students   attendance   evaluation   files    audit   portal
  :3101     :3102      :3103      :3104      :3105        :3106        :3107    :3108   :3109
    │          │          │          │           │            │          │        │     (no DB)
  _tenant  _identity  _academic  _students  _attendance  _evaluation   _files   _audit
               (one PostgreSQL database per service: eduplatform_<service>)
```

| Service | Port | Database | Owns (tables and endpoints) | Module(s) |
|---|---|---|---|---|
| `gateway` | 3000 | none | the public address; `/api/docs`, `/api/playground`, `/api/v1/health` | — |
| `tenant` | 3101 | `eduplatform_tenant` | organizations, settings, modules switched on; `/super-admin/organizations`, `/organization`, `/dashboard` | Platform |
| `identity` | 3102 | `eduplatform_identity` | super admins, staff users, sessions, roles, permissions, portal logins, two-factor, password reset; `/auth`, `/users`, `/roles` | Access |
| `academic` | 3103 | `eduplatform_academic` | branches, branch groups, years, structure, sections, subjects, chapters, calendar | Academic |
| `students` | 3104 | `eduplatform_students` | students, guardians, placements, imports, promotion, document types and documents, portal access | Students |
| `attendance` | 3105 | `eduplatform_attendance` | settings, periods, shifts, registers, staff, leave, devices and punches, imports, alerts, reports | Attendance |
| `evaluation` | 3106 | `eduplatform_evaluation` | exam types, exams, marks, uploads, grading schemes, overviews, public exams, progress reports, remarks, report card settings | Evaluation |
| `files` | 3107 | `eduplatform_files` | uploaded files (student documents, logos, signatures, stamps) | Files |
| `audit` | 3108 | `eduplatform_audit` | the audit log of every service | Audit |
| `portal` | 3109 | none | what parents and students see, read from the other services | Portal |

The names come from one list: `libs/common/src/services.ts` (name, port, `<NAME>_URL` setting).

## 2. One request, step by step

Example: a branch admin opens the Students page, and the web app asks `GET /api/v1/students?branchId=…`.

1. **Gateway, route table** (`apps/gateway/src/route-table.service.ts`). At start (and every few seconds until every service answered) the gateway reads each service's `/api/docs-json` and learns which service answers which path. `GET /api/v1/students` → `students`.
2. **Gateway, who is calling** (`caller-context.service.ts`). The gateway sends the token to Identity once (`POST /internal/callers/resolve`), keeps the answer for `CALLER_CACHE_SECONDS` (30 s), and signs it into the internal header `x-edu-context` with `INTERNAL_SECRET`. If the token is bad, the reason goes in `x-edu-auth-error`.
3. **Gateway, proxy** (`proxy.ts`). The request goes on to `http://localhost:3104` with the signed context and a request id (`x-request-id`, also in the logs).
4. **Service, guards** (`libs/common/src/guards`). `CallerGuard` checks the signature and turns the header into `@CurrentUser()`; `AccessGuard` checks the endpoint's decorator (`@RequirePermission('students.student.view')`, `@Public()`, …) and that the module is on for the organization. No decorator → refused.
5. **Service, controller → service → Prisma.** The service checks the place (`can`, `reachOf` in `libs/common/src/scope.ts`: a branch admin only reaches their branch) and runs the query inside `prisma.forOrganization(organizationId, …)`, so PostgreSQL row security also limits it to the organization.
6. **Back through the gateway** to the browser, unchanged.

A service is never called directly from outside: only the gateway's port is published (docker-compose), and every service refuses a request without a valid `x-edu-context` unless the endpoint is `@Public()`.

## 3. How services talk to each other

There are exactly three ways. A service **never** reads another service's database.

| Need | How | Where |
|---|---|---|
| Read something now (e.g. Attendance needs a section's students) | A typed **client** calls the other service's `/internal/…` route, as the same caller | `libs/common/src/clients/*.client.ts` (e.g. `StudentsClient.placementOn`); routes marked `@InternalOnly()` |
| Tell others that something happened (e.g. a student was deleted) | An **event** written to the service's own `outbox` table in the same transaction; the relay posts it to every listener's `POST /internal/events` | `libs/common/src/events/` (`outbox.ts`, `outbox-relay.ts`, `subscriptions.ts`) |
| Write the audit log | `AuditService.log(tx, …)` inside the transaction; it becomes an `audit.entry` event for the Audit service | `libs/common/src/audit/` |

Inside a service, other modules are reached through small lookup classes, so the feature code doesn't care whether the data is local or remote. Attendance, for example, uses `StudentLookupService`, `AcademicLookupService` and `StaffLookupService`.

**Ids across services are plain ids.** `organization_id`, `student_id`, `user_id` in Attendance or Evaluation have no foreign key: the owner of the row is another service. Before saving one, ask the owner (a client call) whether it exists and is reachable for this user.

**Events are delivered at least once.** A handler may run twice for the same event, so it must be safe to repeat (upsert, or "delete if it exists"). Unsent events stay in `outbox` with `attempts` and `last_error`.

## 4. Folders

```
apps/
  gateway/src/            route-table, caller-context, proxy, docs (joins Swagger), health
  <service>/
    src/main.ts           starts the service on its port
    src/app.module.ts     what the service is made of (guards, Prisma, events, features)
    src/modules/<feature>/
      <feature>.controller.ts   routes and who may call them
      <feature>.service.ts      the rules
      dto/                      request bodies (class-validator, documented in Swagger)
      <feature>.spec.ts         unit tests
      <feature>.module.ts       wiring
    prisma/schema.prisma  this service's tables, with comments
    prisma/migrations/    how its database got to its shape
libs/common/src/          shared code: decorators, guards, clients, events, audit, scope.ts,
                          permissions.ts, services.ts, prisma helpers, testing helpers
test/                     end-to-end tests: every service and the gateway on temporary databases
scripts/                  database setup, migrations, start, split-database, API samples
docs/                     product, modules, ADRs, guides, api/ (flows, playground, Postman, OpenAPI)
KT/                       the onboarding guide (HTML and PDF) and the screens PowerPoint
```

## 5. Running it

| Goal | Command |
|---|---|
| First time | `npm install`, `npm run db:setup`, `npm run db:migrate`, `npm run db:seed` |
| Develop (restarts on save) | `npm run dev` (migrations, then every service and the gateway) |
| Run the built code | `npm run build`, then `npm start` |
| Everything in Docker | `docker compose up --build` (PostgreSQL, migrations, seeds, services, gateway) |
| Is it up? | `GET http://localhost:3000/api/v1/health`: `ok` per service |
| API docs | http://localhost:3000/api/docs (every service, joined); step by step with an editable request: http://localhost:3000/api/playground; to read: [docs/api](../api/README.md) |
| Look at one database | `npm run db:studio -- attendance` |

Settings (`.env`, see `.env.example`): `DATABASE_URL` / `DIRECT_DATABASE_URL` name the **base** database (`…/eduplatform`); each service adds its own suffix (`eduplatform_students`). `<SERVICE>_DATABASE_URL` overrides one service. `<SERVICE>_URL` (e.g. `STUDENTS_URL`) tells the gateway and the other services where a service runs; the defaults are `http://localhost:<port>`. `INTERNAL_SECRET` signs the caller context and must be the same everywhere. `JWT_SECRET` is only needed by Identity.

## 6. Changing the code

1. **Pick the service** that owns the data (table in section 1). A new area that fits none gets its own service: copy a small one (`apps/audit`) and add it to `libs/common/src/services.ts`, `nest-cli.json`, `scripts/services.mjs`, `scripts/databases.mjs`, `docker-compose.yml` and `test/platform.ts`.
2. **Table:** edit `apps/<service>/prisma/schema.prisma`, then `npm run db:migration -- <service> <name>`. Every organization's table has `organization_id` and a row-security policy (copy the footer from the service's first migration).
3. **Endpoint:** controller method with an access decorator, DTO with class-validator rules, service method that filters by organization and checks the place, and `AuditService.log` in the same transaction for every create, update and delete.
4. **Need another service's data?** Add a method to its client in `libs/common/src/clients` and an `@InternalOnly()` route in that service. Need to react to something? Add the event to `subscriptions.ts` and a handler with `events.on(…)`.
5. **Tests** (next section), then `npm run lint && npm run typecheck && npm run test:cov && npm run test:e2e`.
6. **API reference:** put the endpoint in a flow (`scripts/api-flows.mjs`), then run `node scripts/api-samples.mjs` and `node scripts/api-collection.mjs` on sample databases (see [docs/api](../api/README.md#how-these-files-are-made)), so the playground, Postman and OpenAPI keep up.

[adding-a-feature.md](adding-a-feature.md) walks through all of this with a real example.

## 7. Tests

| Kind | Command | What it runs | Helpers |
|---|---|---|---|
| Unit | `npm test` | each service's `*.spec.ts`, no database, no network | `libs/common/src/testing/memory-db.ts` (an in-memory Prisma that reads the service's `schema.prisma` for defaults and relations), `academic-world.ts` (a small structure served through the real `AcademicClient`), `fakes.ts` |
| Coverage gate | `npm run test:cov` | the unit tests with coverage; fails under 80 % of lines, statements and functions or 70 % of branches (CI runs this) | — |
| Audit coverage | part of the unit tests | every create / update / delete of a service writes the audit log | `audit-coverage.spec.ts` in each service |
| End-to-end | `npm run test:e2e` | every service and the gateway on temporary databases (deleted afterwards), called through the gateway like the web app | `test/platform.ts`, `test/helpers.ts` |

Every feature has an **isolation test**: data of organization A is invisible from organization B, and a branch admin can't reach another branch.

Today: 698 unit tests (98 % of lines) and 211 end-to-end tests pass.

## 8. Upgrading an installation from the single database

Installations made before ADR-0040 have one database. Run this once, on a copy first:

1. Back up the old database (`pg_dump eduplatform > before-split.sql`).
2. `npm run db:setup && npm run db:migrate` creates and migrates `eduplatform_<service>` (do **not** run `db:seed`: the rows come from step 3).
3. `node scripts/split-database.mjs` copies every row into its service's database. It is safe to run again, and at the end it lists old tables that had rows but went nowhere.
4. Start the services and check them. Keep the old database until you are sure.

## 9. When something goes wrong

| What you see | Usual cause |
|---|---|
| `/api/docs` misses a service's endpoints | that service was not running when the page was built: start it; the gateway asks again on the next page load |
| `503 The service is not available; try again` | the service is down or `<SERVICE>_URL` points to the wrong place: check `/api/v1/health` |
| `401` on every call to one service | `INTERNAL_SECRET` differs between the gateway and that service |
| `403 Change your temporary password first` | a first login: call `POST /api/v1/auth/change-password` |
| `403 The … module is not switched on for your organization` | the super admin hasn't switched the module on for the organization |
| An event never arrives | look at the sender's `outbox` table: `attempts` and `last_error` say why |

## 10. What changed compared with the single NestJS app

| Before (ADR-0015) | Now (ADR-0040) |
|---|---|
| One app on port 3000 | A gateway on 3000 and nine services on 3101–3109 |
| One Prisma schema and database | One schema and database per service (`apps/<service>/prisma`) |
| `src/modules/<feature>` | `apps/<service>/src/modules/<feature>` |
| Services called each other's classes | Typed HTTP clients and `/internal` routes; events through the outbox |
| Login checked by every request's guard | Checked once at the gateway, passed on as a signed `x-edu-context` |
| Swagger from one app | Each service's Swagger, joined by the gateway at the same address |
| Foreign keys across all tables | Foreign keys only inside a service; ids from other services are plain ids |

Next on the roadmap: spreading organizations over several databases (tenant sharding, ADR-0024), then the importer and the pilot.
