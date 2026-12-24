# Module documentation

One document per module of EduPlatform: what it is for, its screens / endpoints and its rules.

| Module | In plain words | Status | Document | Code |
|---|---|---|---|---|
| platform | Organizations (with their type), branches; which modules each organization has | **Built** | [platform.md](platform.md) | Tenant service: `apps/tenant/src/modules/`; branches in Academic: `apps/academic/src/modules/branches` |
| access | Login, users, roles and permissions, roles at the organization or a branch | **Built** | [access.md](access.md) | Identity service: `apps/identity/src/modules/` (`auth`, `users`, `roles`); `libs/common/src/scope.ts` |
| audit | Who changed what, where, when | **Built** | [audit.md](audit.md) | Audit service: `apps/audit/src/audit-log`; `libs/common/src/audit` |
| academic | Academic years, the structure shaped by the organization's type, sections per branch, subjects, calendar | **Built** | [academic.md](academic.md) | Academic service: `apps/academic/src/modules/academic` |
| students | Admission, profiles, placements and their history, outgoing students, promotion, import, documents | **Built** | [students.md](students.md) | Students service: `apps/students/src/modules/students` |
| attendance | Daily and period-wise attendance, staff, leave, imports, biometric devices, alerts, reports (ADR-0039) | **Built** | [attendance.md](attendance.md) | Attendance service: `apps/attendance/src/modules/attendance` |
| evaluation | Exam types, exams for a part of the structure, marks by hand and by CSV, results with ranks; syllabus chapters, grading schemes, overviews; +2 colleges: public exams and progress reports; report cards with internal and consolidated exams, remarks, branding and signatures | **Built** | [evaluation.md](evaluation.md) | Evaluation service: `apps/evaluation/src/modules/evaluation` |
| portal | Parents and students see their children's / own details, attendance, documents, exam results and report cards, and ask for leave | **Built** | [portal.md](portal.md) | Portal service: `apps/portal/src/portal` |
| imports | Import students and other data from Excel / CSV | Design | [imports.md](imports.md) | — |
| files | Storing uploaded files (student documents, logos, signatures and stamps) | **Built** | [files.md](files.md) | Files service: `apps/files/src/files` |

To see how the modules are used one after another, open the [API guide](../api/README.md): 13 flows from a new organization to the end of the year, also as a playground at http://localhost:3000/api/playground.

`identity.md` was merged into `access.md`.

## Reading the design documents

The documents marked **Design** were written before the backend was simplified ([ADR-0015](../adr/0015-simplified-backend.md)). Their purpose, data and rules still describe the product; their technical parts do not match today's code:

| They say | Today |
|---|---|
| a PostgreSQL schema per module, `tenant_id` | one Prisma schema (`prisma/schema.prisma`), `organization_id`, same row security |
| paths like `/academic/...`, `/admin/...` | paths like `/api/v1/academic-years`, super admin under `/api/v1/super-admin/...` |
| permissions ending in `.manage` | view / create / update / delete ([access.md](access.md)) |
| outbox events, Keycloak, OpenAPI files in `packages/contracts` | direct service calls, JWT login, Swagger generated from the code |

When a module is built, its document is rewritten to match the code (as platform, access and audit were).
