# Architecture decision records

Each file records one significant decision: the context, the decision, and its consequences. Accepted ADRs are not edited. To change a decision, write a new ADR that supersedes the old one and mark the old one `Superseded by ADR-XXXX` in this table.

**Start with [ADR-0040](0040-services-now-sharding-next.md)**: it describes how the backend is built today: a gateway and nine services, each with its own database. Inside each service, [ADR-0015](0015-simplified-backend.md)'s simple NestJS patterns still apply. [ADR-0024](0024-microservices-and-tenant-sharding.md) describes the rest of the way: organizations spread over several databases (next).

| ADR | Title | Status |
|---|---|---|
| [0001](0001-modular-monolith.md) | Modular monolith, extractable to services | Superseded by ADR-0015 |
| [0002](0002-postgresql-rls-multitenancy.md) | PostgreSQL, schema per module, Row-Level Security for tenants | Superseded by ADR-0015 (PostgreSQL and row security kept) |
| [0003](0003-identity-keycloak.md) | Keycloak for authentication; authorization in our own access module | Superseded by ADR-0015 |
| [0004](0004-monorepo-stack.md) | pnpm + Turborepo monorepo with NestJS and Next.js | Superseded by ADR-0015 (NestJS, Next.js kept) and ADR-0016 (npm) |
| [0005](0005-data-conventions.md) | IDs, time, money, soft delete and audit conventions | Accepted |
| [0006](0006-events-outbox.md) | Domain events through a transactional outbox | Superseded by ADR-0015; outbox brought back by ADR-0040 |
| [0007](0007-greenfield-no-legacy-schema.md) | Greenfield build; legacy data enters only through the importer | Accepted |
| [0008](0008-repository-layout.md) | Separate backend and frontend folders in one workspace; Node.js 24 | Superseded by ADR-0013 (Node.js 24 still applies) |
| [0009](0009-database-roles.md) | Database roles and cross-tenant access paths | Superseded by ADR-0015 |
| [0010](0010-api-documentation.md) | API documentation: OpenAPI, Swagger UI, generated Postman collections | Superseded by ADR-0015 (Swagger from the code) |
| [0011](0011-microservice-ready-services.md) | Microservice-ready backend: one package per service | Superseded by ADR-0015 |
| [0012](0012-local-development-without-docker.md) | Local development without Docker for now; PostgreSQL 18 | Superseded by ADR-0040 (Docker Compose is one way to run it; `npm run dev` still works without) |
| [0013](0013-separate-frontend-and-backend-repositories.md) | Separate repositories for backend and frontend | Accepted |
| [0014](0014-local-keycloak-and-in-memory-cache.md) | Keycloak installed locally; in-memory cache | Superseded by ADR-0015 |
| [0015](0015-simplified-backend.md) | A simple, conventional backend | One app superseded by ADR-0040; its patterns apply inside each service (package manager: see ADR-0016) |
| [0016](0016-npm-instead-of-pnpm.md) | npm instead of pnpm, in both repositories | Accepted |
| [0017](0017-predefined-roles-and-multiple-roles.md) | Predefined roles managed by the super admin, several roles per user | Accepted (organizations may now change predefined roles' permissions: ADR-0029) |
| [0018](0018-roles-at-places.md) | Roles apply at a place: organization, institution or campus | Superseded by ADR-0030 (organization or branch) |
| [0019](0019-academic-structure.md) | Academic structure: configurable class levels, classes per campus, batches | Superseded by ADR-0030 (levels by organization type, sections per branch, no batches) |
| [0020](0020-students.md) | Students: admission at a campus, shared guardians, one section per year | Accepted (places, placements as periods, outgoing students, import: ADR-0030; details, import records: ADR-0031) |
| [0021](0021-attendance.md) | Attendance: daily records per section, versions instead of overwrites, a correction window | Accepted |
| [0022](0022-portal.md) | Parent and student portal: logins linked to records, no roles | Accepted |
| [0023](0023-files-and-documents.md) | Files on the server's disk behind the API; student documents with types and review | Accepted |
| [0024](0024-microservices-and-tenant-sharding.md) | Move to microservices, with tenants spread over several databases | Accepted; services done by ADR-0040, tenant sharding next |
| [0025](0025-institutions-by-super-admin-without-types.md) | Institutions are added by the super admin, and have no type | Superseded by ADR-0030 (branches; organizations have a type) |
| [0026](0026-deactivate-campuses-and-institutions.md) | Campuses and institutions are deactivated, not deleted | Accepted, now for branches (ADR-0030) |
| [0027](0027-mandatory-add-only-audit-log.md) | The audit log is mandatory and add-only, and covers logins and document access | Accepted |
| [0028](0028-login-security.md) | Login security: real visitor addresses, lockout, sessions, forced password change, two-step login | Accepted (request and login limits: ADR-0044) |
| [0029](0029-organizations-customize-predefined-roles.md) | Organizations may change the permissions of predefined roles | Accepted |
| [0030](0030-organization-branches-and-academic-engine.md) | Organization → Branches, and one academic engine shaped by the organization's type | Accepted (import of valid rows only: ADR-0031; promotion of chosen students: ADR-0034) |
| [0031](0031-student-details-and-import-records.md) | More student details with strict rules, sensitive details, import records (valid rows only), top rankers | Accepted |
| [0032](0032-groups-per-branch.md) | Each branch runs some of the organization's groups (Intermediate) | Accepted |
| [0033](0033-courses-without-specializations.md) | Courses without specializations (a hidden "whole course" level); editing and deleting courses | Accepted |
| [0034](0034-promote-chosen-students-and-add-next-year-sections.md) | Promote chosen students or a whole section; add a missing next-year section from the promotion page | Accepted |
| [0035](0035-evaluation-exams-and-marks.md) | Evaluation, part 1: exam types, exams with subjects, marks entry and CSV upload | Accepted |
| [0036](0036-admin-issued-password-reset.md) | Admin-issued password reset with a generated temporary password | Accepted |
| [0037](0037-evaluation-syllabus-grades-report-cards.md) | Evaluation, part 2: syllabus chapters, grading schemes, report cards, overviews, results in the portal | Accepted |
| [0038](0038-finish-v1-before-the-microservices-migration.md) | Finish v1 in today's backend (password reset, period-wise and biometric attendance, pilot) before the microservices migration | Order changed by ADR-0040 (services first, at the owner's request) |
| [0039](0039-independent-attendance-module.md) | Attendance as an independent module: settings per branch, periods, staff, leave, import, devices, alerts, reports, dashboards | Accepted; extends ADR-0021 |
| [0040](0040-services-now-sharding-next.md) | Split the backend into a gateway and nine services, each with its own database; tenant sharding next | Accepted; carries out ADR-0024 except sharding |
| [0041](0041-evaluation-for-intermediate-colleges.md) | Evaluation for intermediate (+2) colleges: exam type patterns, negative marks, optional pass marks, subject ranks, old mark sheets | Accepted; amends ADR-0035 and ADR-0037 |
| [0042](0042-public-exams-and-progress-reports.md) | Public exams, progress reports with the CPI, and marks reports | Accepted; its point 7 replaced by ADR-0043 for reports |
| [0043](0043-report-cards-part-2.md) | Report cards, part 2: internal and consolidated exams, remarks, branding, and reports by organization type | Accepted |
| [0044](0044-request-limits-per-person.md) | Request limits per person, and a login limit that fits a whole college | Accepted; amends ADR-0028 |

Template for new ADRs:

```md
# ADR-XXXX: Title
Status: Proposed | Accepted | Superseded by ADR-YYYY
Date: YYYY-MM-DD

## Context
## Decision
## Consequences
## Alternatives considered
```
