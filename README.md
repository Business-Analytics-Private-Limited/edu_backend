# EduPlatform backend (working name)

A multi-tenant management platform for schools and colleges: many organizations (school groups, college societies, each with its branches) use one system, and each sees only its own data.

This repository is the **backend API**. The web app and the super admin console are in the separate **eduplatform-frontend** repository.

## What it does today

| Area | Who | What |
|---|---|---|
| **Login** | Everyone | Super admins log in at `/auth/super-admin/login`, organization users at `/auth/login`. `/auth/me` says who you are and what you may do. |
| **Super admin area** | EduPlatform staff | Dashboard; create organizations (with their first admin); edit, suspend and activate them; switch modules on and off (Academic, Students, Attendance, Evaluation, Portal, Import). |
| **Predefined roles** | EduPlatform staff | Organization admin, Director, Principal, Branch admin, Senior / Junior faculty, DTP operator, Parent, Student. The super admin sets their default permissions and can create more; each organization may customize its copies. |
| **Organization area** | An organization's users | Dashboard; the organization's details and type; branches; staff users; own roles (View / Create / Edit / Delete grid); audit log. |
| **Roles at places** | Built in | A user has one or more roles, each for the whole organization or one branch. A Branch admin sees and manages only their branch. Nobody can hand out more than they have. |
| **Multi-tenancy** | Built in | Every query is limited to the user's organization, and PostgreSQL row security blocks mistakes. |
| **Students** (module) | Organizations with the Students module | Admission at a branch (optionally with section and parent in one go; lateral entry); profile with a timeline; section and branch changes from a date, keeping history; outgoing students (transferred, discontinued, completed) and re-admission; promotion along each year's progression, with undo; automatic or manual admission numbers; import into one chosen section; documents (types, upload, verify / reject, download). |
| **Attendance** (module) | Organizations with the Attendance module | Settings per organization with branch overrides (daily or period-wise marking, weekly off days, lock days, threshold, alerts); a section's register per day or period, bulk marking, corrections kept as versions; working-day exceptions and shifts; staff check-in / check-out and the staff register; leave for staff, parents and students with approval; CSV import with a check step; biometric devices (JSON API, ZKTeco / eSSL iclock, or read by the server over SOAP/XML or JSON) with device-user mapping; bandh days; low-attendance alerts; reports in CSV, Excel and PDF; dashboards per role. |
| **Evaluation** (module) | Organizations with the Evaluation module | Exam types; exams for a part of the structure with subjects, maximum / pass marks and syllabus chapters; marks by hand or CSV upload; results with ranks; lock / unlock; grading schemes; report cards as PDF; overviews per exam and per year; results in the portal; public exams and progress reports; internal + external and consolidated exams, remarks, brand color, signatures and a live preview of report cards. |
| **Portal** (module) | Parents and students | Logins given by staff from a student's page; a parent's login covers all their children; they see details, attendance, documents, and the results and report cards of locked exams, ask for leave, and see nothing of the staff side. |
| **Academic** (module) | Organizations with the Academic module | Academic years for the whole organization; a structure shaped by the organization's type (School: Class → Section; Intermediate: Junior / Senior / Long Term → Group → Stream → Section; Degree / Engineering: Course → Specialization → Year → Section); sections per branch; subjects (attached to a class, inherited below); calendar with weekly off days and holidays. |

The backend is a **gateway and nine services**, each with its own database (ADR-0040). The API is the same as before the split: the frontend calls only the gateway. Next: organizations spread over several databases (tenant sharding, ADR-0024), then the importer and a pilot. See `docs/06-roadmap.md`. Module by module: [docs/modules/README.md](docs/modules/README.md).

## Getting started

Prerequisites: Node.js 22+ (24 recommended), PostgreSQL 18 installed locally. npm comes with Node.js.

```sh
copy .env.example .env  # then put your Postgres password in DATABASE_ADMIN_URL
npm install             # also builds every service's database client
npm run db:setup        # creates the two roles and one database per service (once)
npm run db:migrate      # creates the tables in every service's database
npm run db:seed         # adds the module list and the first super admin (from .env)
npm run dev             # starts every service and the gateway, restarts on save
```

Or, with Docker: `docker compose up --build` (PostgreSQL, migrations and seeds, every service and the gateway).

- **API playground**, step by step with editable requests: **http://localhost:3000/api/playground**
- Swagger (every service's endpoints, joined): **http://localhost:3000/api/docs**
- Postman: import [`docs/api/EduPlatform.postman_collection.json`](docs/api/EduPlatform.postman_collection.json) (one folder per flow, every endpoint with a real sample answer), or *Import → Link →* `http://localhost:3000/api/docs-json`
- Every endpoint in order of use, with who may call it and a sample answer: [docs/api/README.md](docs/api/README.md); Swagger file with examples: [docs/api/openapi.json](docs/api/openapi.json)
- First login: `POST /api/v1/auth/super-admin/login` with `SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD` from `.env`.
- Is everything up? `GET http://localhost:3000/api/v1/health` lists every service.

## The services

| Service | Port | Its own database | What it keeps |
|---|---|---|---|
| `gateway` | 3000 | none | the only public address: routes requests, checks the login once, joins the API docs |
| `tenant` | 3101 | `eduplatform_tenant` | organizations, their settings and modules |
| `identity` | 3102 | `eduplatform_identity` | login, sessions, super admins, staff users, roles and permissions, portal logins, password reset |
| `academic` | 3103 | `eduplatform_academic` | branches, groups, academic years, structure, subjects, chapters, holidays |
| `students` | 3104 | `eduplatform_students` | students, guardians, placements, imports, promotion, documents, portal access |
| `attendance` | 3105 | `eduplatform_attendance` | registers, staff, leave, imports, biometric devices, alerts, reports |
| `evaluation` | 3106 | `eduplatform_evaluation` | exams, marks, grading, report cards |
| `files` | 3107 | `eduplatform_files` | uploaded files |
| `audit` | 3108 | `eduplatform_audit` | the audit log |
| `portal` | 3109 | none | what parents and students see, read from the other services |

## How a request flows

```
Browser / frontend
   │  GET /api/v1/branches   (header: Authorization: Bearer <token>)
   ▼
GATEWAY (apps/gateway)
  route-table.service.ts     which service answers GET /api/v1/branches? (from each service's Swagger)
  caller-context.service.ts  who is calling? asks Identity once, signs the answer into x-edu-context
  proxy.ts                   sends the request on, with a request id
   ▼
ACADEMIC SERVICE (apps/academic)
  ThrottlerGuard             too many requests? → 429
  CallerGuard                the gateway's x-edu-context → who is calling, else 401   libs/common/src/guards
  AccessGuard                allowed by the endpoint's decorator? → 403
  Controller → Service       the logic                       apps/academic/src/modules/branches/
  PrismaService              runs the query for this organization (forOrganization)
   ▼
PostgreSQL (eduplatform_academic)   row security: only this organization's rows
```

A service that needs another service's data calls it with a client from `libs/common/src/clients` (e.g. `StudentsClient`), for the same person. Changes other services must hear about go through the outbox as events (`libs/common/src/events`).

## Folders

```
apps/
  gateway/                   the public address (no database)
  <service>/
    src/main.ts              starts the service on its port
    src/app.module.ts        what the service is made of
    src/modules/<feature>/   controller, service, dto/, module (the NestJS pattern)
    src/prisma/              the service's database connection
    prisma/schema.prisma     the service's tables, with comments
    prisma/migrations/       how its database got to its current shape
libs/common/src/             shared by every service
  decorators/                @Public, @LoggedIn, @SuperAdminOnly, @OrganizationUser, @PortalUser,
                             @RequirePermission, @InternalOnly, @CurrentUser, @OrganizationId
  guards/                    caller.guard.ts (who?), access.guard.ts (allowed?)
  clients/                   calls to other services (TenantClient, StudentsClient, …)
  events/                    outbox, relay, who listens to what (subscriptions.ts)
  audit/                     AuditService.log (sent to the Audit service)
  health/                    GET /api/v1/health of each service
  permissions.ts             the list of every permission
  scope.ts                   can() and reachOf(): permissions at a place
  services.ts                the list of services and their ports
test/                        end-to-end tests: every service + the gateway, temporary databases
scripts/                     database setup, migrations, start scripts, split-database.mjs
infra/database/              roles and the row-security footer of every first migration
docs/                        product design and decisions
```

Each feature folder has the same four kinds of files: `*.controller.ts` (routes), `*.service.ts` (logic), `dto/` (what a request may contain) and `*.module.ts` (wiring).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Applies new migrations, then runs every service and the gateway, restarting on save |
| `npm run test` | Unit tests (no database) |
| `npm run test:cov` | Unit tests with coverage (at least 80 %, as in CI) |
| `npm run test:e2e` | End-to-end tests on temporary databases (deleted afterwards) |
| `npm run lint` / `npm run typecheck` / `npm run format` | Code checks and formatting |
| `npm run db:migration -- <service> <name>` | Creates a migration after you edit `apps/<service>/prisma/schema.prisma` |
| `npm run db:migrate` | Applies every service's migrations |
| `npm run db:seed` | Adds the module list and the first super admin |
| `npm run db:studio -- <service>` | Opens Prisma Studio on one service's database |
| `npm run db:reset` | Deletes and recreates the development databases (all data lost) |
| `node scripts/split-database.mjs` | Upgrades an installation from the old single database (ADR-0040) |

## Documents

| Document | What it answers |
|---|---|
| [KT/](KT/) | The onboarding guide for new developers (HTML and PDF) and the screens of every role (PowerPoint) |
| [docs/guides/backend-architecture.md](docs/guides/backend-architecture.md) | The gateway and the nine services: how a request flows, how services talk, running, testing, upgrading |
| [docs/api/README.md](docs/api/README.md) | Every endpoint in 13 flows, who may call it, a real sample answer; playground, Postman collection and OpenAPI file |
| [docs/guides/getting-started.md](docs/guides/getting-started.md) | Setup, first login, troubleshooting |
| [docs/guides/adding-a-feature.md](docs/guides/adding-a-feature.md) | How to add a new feature, step by step |
| [docs/01-product-requirements.md](docs/01-product-requirements.md) | Who uses it, what v1/v2/v3 contain |
| [docs/modules/README.md](docs/modules/README.md) | Every module: what is built, its endpoints and rules |
| [docs/04-roles-and-permissions.md](docs/04-roles-and-permissions.md) | Roles, places and permissions |
| [docs/06-roadmap.md](docs/06-roadmap.md) | Build phases |
| [docs/adr/](docs/adr/) | Decisions; ADR-0040 describes today's structure, ADR-0017 / 0018 the roles |
