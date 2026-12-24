# Working agreement for this repository

Read this first in every session. The design lives in `docs/`, and decisions live in `docs/adr/` (start with ADR-0040, then ADR-0015 for the patterns inside each service).
If a change conflicts with an accepted ADR, write a new ADR that supersedes it. Don't silently diverge.

## Team

Two developers: the project owner and Claude, with interns and freshers joining. There is no separate reviewer, so automated tests are the safety net.

## Project context (decided with the owner, 2026-09-28)

- This is a **greenfield** build. The owner's earlier single-institute MySQL application is only a requirements reference. Don't port its code or schema (ADR-0007).
- A tenant is an **organization of one type** (School, Intermediate, Degree, Engineering) with one or more **branches** (organization → branch, ADR-0030). The type shapes its academic structure.
- Institution priority: (1) junior / intermediate colleges (11th–12th, MPC/BiPC/CEC groups; the owner calls these "K12"), (2) degree and engineering colleges, (3) schools.
- Only the **platform super admin** switches modules on for organizations. Organizations choose among what was granted.
- Parent and student logins are in v1.
- Hosting is undecided (DigitalOcean or AWS). Keep everything provider-neutral.
- The v1 / v2 / v3 scope in `docs/01-product-requirements.md` has been accepted.

## Current status

- Phase 0 (design) and Phase 1 (foundation) done.
- **2026-09-29: backend rebuilt as one simple NestJS app** (ADR-0015): login (super admin and organization users), super admin area (organizations, modules), tenant admin area (organization, institutions, campuses, users, roles, audit log). Tests pass.
- **2026-10-09: organization → branches and one academic engine by organization type** (ADR-0030): branches replace institutions / campuses; structure presets per type; placements as periods; outgoing students; import into a section; automatic / manual admission numbers; promotion along progression links. 120 e2e tests pass.
- **2026-10-13: student details, sensitive details, import records, top rankers** (ADR-0031): optional details with one set of strict rules (`students/student-rules.ts`) for the form, editing and import; `students.sensitive.view`; imports save the valid rows and record the excluded ones (IMP-0001 …, no file kept, no undo); top rankers with learner levels.
- **2026-10-13: groups per branch** (ADR-0032): each branch of an Intermediate organization runs some of the organization's groups (`branch_groups`); sections only under those.
- **2026-10-14: courses without specializations** (ADR-0033): a hidden "whole course" level (`classes.placeholder`), never shown in names; edit / delete courses and specializations (`/academic-structure/programmes/:id`).
- **2026-11-10: promotion of chosen students or a whole section** (ADR-0034): `studentIds` per section; targets grouped by year; a missing next-year section is added from the promotion page (`nextPlace` in the preview); old placements end on the year's last day; roll-number clashes say who has the number. Also: a student moved on a day already marked keeps that mark (the new register takes it over, `markedIn`); duplicate names, emails and codes say what is taken although row security hides the column; audit-coverage exceptions for the course helpers. 127 e2e and 17 unit tests pass.
- **2026-11-25: Evaluation module, part 1** (ADR-0035): exam types; exams for a part of the structure at one branch or every branch, with subjects and their maximum / pass marks; marks by hand and by CSV upload (check first, valid rows saved, MKS-0001 records); results with ranks; lock / unlock. Other modules' records are plain ids, ready for its own service. Later the same day: each section has its own subjects (the New exam form offers the chosen part's subjects, with fallbacks for sections not set up), and a portion note per subject. 136 e2e and 17 unit tests pass.
- **2026-11-27: Evaluation part 1 checked**: more tests (numbers in uploads, CLEAR, decimals, subject dates, branch and organization separation, audit, a student moved before the exam) and unit tests of `readMark`, `resultOf`, `rank`. Fixed: an upload with numbers instead of text, the cleared count, subject dates outside the exam. 142 e2e and 25 unit tests pass.
- **2026-11-27: Evaluation part 2** (ADR-0037): syllabus chapters per subject (Academic), ticked per exam subject (plain ids); grading schemes (bands from a percentage up, default scheme, grade per subject, overall grade, GPA); report card settings with a logo and PDFs with pdfkit (one student, or in bulk per section / branch); overviews per exam (branch, group, section, subjects, toppers, weak subjects, grade spread) and per year; results and report cards of LOCKED exams in the portal. 151 e2e and 25 unit tests pass.
- **2026-11-27: admin-issued password reset** (ADR-0036): `POST /users/:id/reset-password` (same reach rule as name / status) and, for an organization's admins, `POST /super-admin/organizations/:id/admins/:userId/reset-password`; the API generates a temporary password, shown once, never logged; the person must change it at the next login, their sessions end and a lockout is lifted. 138 e2e and 17 unit tests pass.
- **2026-11-27: order of work decided** (ADR-0038): ADR-0024 (microservices, tenant shards) is accepted but starts after the v1 pilot. First password reset, then period-wise attendance, biometric attendance, importer and pilot. Roadmap brought up to date.
- **2026-11-27: work branch is `pavan`**: evaluation, password reset and the roadmap are merged together on `pavan`, which goes to `dev` by pull request. The roadmap's ADR became ADR-0038 (0035–0037 were taken). 162 e2e and 25 unit tests pass.
- **2026-11-30: Evaluation checked**: docs brought up to date (module list, roadmap); the web app gained an Edit exam screen (`PATCH /exams/:id`) and shows Evaluation as live on the dashboard. No backend code changed. 162 e2e and 25 unit tests pass.
- **2026-12-03: settings for every staff user**: `GET /organization/settings` (any staff user) gives the type, levels, admission numbering, time zone, weekly off days and correction window without contact details. Fixes DTP operators getting "No access" on Add student and Import students, and faculty opening a register without a date, because those screens read `/organization` (which needs `platform.organization.view`). 162 e2e and 25 unit tests pass.
- **2026-12-03: Attendance as an independent module** (ADR-0039): settings per organization with branch overrides (marking mode, weekly off days, lock days, threshold, alert channels, merge rule); periods and period-wise marking; working-day exceptions; shifts; bulk marking and history; lock with `attendance.record.unlock`; staff check-in / check-out and staff register; leave for staff, parents and students with approval; CSV import with a check step (ATT-0001 …); biometric devices (JSON API with a key, ZKTeco / eSSL iclock by serial number), device-user mapping, punches with dedupe and an unmapped list; low-attendance alerts (APP now, SMS / email LOGGED; hourly with `ATTENDANCE_ALERTS=on`); reports in CSV / Excel / PDF; dashboards per role and `GET /super-admin/attendance/overview`. Other modules are reached through `StudentLookupService`, `AcademicLookupService`, `StaffLookupService` and events (`student.deleting`). `organizations.attendance_correction_days` moved to `attendance_settings.lock_days`. Branch admins may now change their branch's attendance settings. 198 e2e and 38 unit tests pass.
- **2026-12-04: microservices** (ADR-0040, carries out ADR-0024 except sharding): a gateway (`apps/gateway`, port 3000) and nine services in a NestJS monorepo, each with its own database: tenant, identity, academic, students, attendance (with the biometric adapters), evaluation, files, audit, portal (no database). Shared code in `libs/common` (guards, decorators, clients, outbox events, audit, health). The gateway checks the login once and signs who is calling into `x-edu-context`; services call each other with typed clients and `/internal/*` routes; events go through each service's outbox. The API is unchanged. Docker Compose, `scripts/split-database.mjs` for existing installations, health per service, per-service `db:migration`. Next: tenant sharding.
- **2026-12-04: unit tests for every service**: 651 unit tests (98 % of lines, 96 % of functions, 88 % of branches) on an in-memory database (`libs/common/src/testing/memory-db.ts`, which reads each service's `schema.prisma` for defaults and relations) and a small academic world served through the real `AcademicClient` (`libs/common/src/testing/academic-world.ts`). CI runs `npm run test:cov`, which fails under 80 % of lines, statements and functions or 70 % of branches. 198 e2e tests pass.
- **2026-12-04: KT pack and API reference**: `docs/api/` (every endpoint with real sample answers: Postman collection, OpenAPI with examples, README; made by `scripts/api-samples.mjs` and `scripts/api-collection.mjs` on sample databases), `docs/guides/backend-architecture.md`, and `KT/` (onboarding guide HTML / PDF and the screens PowerPoint, updated for the services and Attendance). Gateway: `/api/docs` asks services that started late again. No API change; the frontend needs no change.
- **2026-12-21: Evaluation for intermediate (+2) colleges** (ADR-0041), from the owner's +2 mark sheets: exam type patterns (`exam_type_subjects`: usual subjects with maximum and optional pass marks; a new exam without subjects takes them), negative marks per type / exam (down to minus the maximum), optional pass marks (result COMPLETE when no subject has any), subject ranks in results, old sheet headings (`ADM_No`, "Physics Marks"; branch, section, out of, ranks, total, percent ignored). Schools unchanged. Next: report cards for +2 (with the cumulative performance index).
- **2026-12-23: Public exams and progress reports** (ADR-0042): public exam types with papers, results uploaded per hall ticket, overall percentage of both years; the +2 progress report (CPI, class average, top five, public results, attendance per month; screen and PDF, one student or a section); marks report of chosen students; `classFigures` on exam results. The report card of one exam (schools) is unchanged. 205 e2e and 675 unit tests pass. Next: progress report in the portal.
- **2026-12-23: Report cards, part 2** (ADR-0043): internal exams added to an exam and consolidated cards with weights (`exam_parts`); remarks; attendance with late days on the card; brand color, watermark, signature and stamp per branch; live preview (`POST /report-card-settings/preview`); reports by organization type (`report-types.ts`, `reports` in the settings). Next: semesters / credits / CGPA once the owner approves the designs; progress report in the portal.
- **2026-12-24: API reference by flow, and an API playground**: every endpoint (243) is in one of 13 flows in the order people use them (`scripts/api-flows.mjs`; `api-collection.mjs` stops when one is missing), which shapes `docs/api/README.md`, the Postman folders and the playground (`docs/api/playground.html`, served by the gateway at `/api/playground`: recorded answers, or real requests to that server with ids and token filled in). Docs brought up to date with ADR-0041 to ADR-0043 and the biometric PULL devices, punch archive and bandh days of the same day. Fixed: after changing a temporary password the gateway kept refusing for up to 30 seconds; it now asks Identity again. 211 e2e and 704 unit tests pass.
- **2026-12-24: Biometric fixes**: raw punches stay in the database for 30 days (never less than the lock, never while waiting for a mapping), so a late punch or a late mapping still counts; `autoMapByAdmissionNo` is off unless chosen (existing push devices switched off by a migration); bandh needs `attendance.calendar.update` and follows the lock; the addresses of PULL devices must be public (`adapters/device-request.ts`, `BIOMETRIC_PRIVATE_URLS`). 213 e2e and 732 unit tests pass.
- **2026-12-24: API playground with a side menu and one login**: flows are the main headers of the side menu, their steps and other endpoints the sub headers; a login page (super admin; staff, parent or student; or a pasted token) keeps the JWT in memory and sends it as the bearer token with every request, with several logins to switch between. Opens in live mode when a gateway serves it. Only `docs/api/playground.html` and `playground.js` changed; the API is unchanged. All 95 steps of the 13 flows checked on an empty server.
- Update this section at the end of every working session.

## Keep it simple

The code must be easy for a fresher to read and change:
- Follow the NestJS documentation's patterns: `apps/<service>/src/modules/<feature>/` with `<feature>.controller.ts`, `<feature>.service.ts`, `dto/`, `<feature>.module.ts`. Code shared by services goes in `libs/common`.
- A service never reads another service's database: it calls that service with a client from `libs/common/src/clients`, or listens to its events (`libs/common/src/events/subscriptions.ts`).
- No extra layers (facades, ports, injection tokens, packages) unless the owner asks for them.
- Every file starts with a short comment saying what it is for. Comments explain *why*.
- Build only the features in scope now.

## Non-negotiable rules

1. **Every table that belongs to an organization has `organization_id`** and a row-security policy in its migration (copy the pattern from the first migration). Services filter by `organizationId` and run queries inside `prisma.forOrganization(...)`; `prisma.forAllOrganizations(...)` is only for super admin screens and login.
2. **Every endpoint declares who may call it:** `@Public`, `@LoggedIn`, `@SuperAdminOnly`, `@OrganizationUser` or `@RequirePermission('module.resource.action')`. The AccessGuard refuses endpoints without one.
3. **Every feature ships with an isolation test**: data created in organization A is invisible from organization B.
4. **IDs are UUIDv7. Timestamps are `timestamptz` in UTC.** Time zone, currency and locale come from organization settings.
5. **Schema changes only through Prisma migrations** (`npm run db:migration -- <service> <name>`, then `npm run db:migrate`). Never edit a production database by hand.
6. **Every create, update and delete of business data is written to the audit log** (`AuditService.log`, in the same transaction).
7. **Request bodies are DTO classes with class-validator rules**, so they are checked and documented in Swagger automatically.
8. **Records that belong to a branch store `branch_id`, and services check permissions at that place** (`can`, `reachOf` in `libs/common/src/scope.ts`, ADR-0030). Things above sections (years, structure, subjects, settings) belong to the whole organization. The isolation tests also prove a branch admin can't see or change another branch's records.
9. Don't reuse the previous single-institute product's name anywhere in this repository. "EduPlatform" is a working name until the product is named.

## Naming

- Permissions: `module.resource.action`, lowercase, dot-separated (for example `attendance.record.mark`). The list is in `libs/common/src/permissions.ts`.
- Database: snake_case tables and columns, plural table names (Prisma `@@map` / `@map`).
- API: `/api/v1/<resource>`, kebab-case paths, JSON bodies in camelCase. Super admin routes under `/api/v1/super-admin/...`.

## Stack

NestJS 11 (monorepo mode) + TypeScript, PostgreSQL 18 with Prisma 6 (one schema and database per service), JWT login (`@nestjs/jwt`, bcryptjs), class-validator, `@nestjs/swagger`, Jest. One package, npm. Local PostgreSQL with `npm run dev`, or `docker compose up` (ADR-0040).

This is the backend repository. The Next.js web and admin apps live in the separate `eduplatform-frontend` repository (ADR-0013); they call this API over HTTP.
