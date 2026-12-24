# Module: portal (parents and students)

| | |
|---|---|
| Status | **Built (parts 1 and 2):** parent and student logins; details, attendance, documents, leave requests, exam results and report cards |
| Code | `apps/portal/src/portal/` (Portal service, no database); logins in `users` (`kind`, `guardian_id`, `student_id`) |
| Decisions | ADR-0022; leave ADR-0039; results and report cards ADR-0037 and ADR-0043 |
| Switched on by | the super admin, per organization (module key `portal`, needs `students`) |

## In plain words

- Staff give a **student** or a **parent** a login from the student's page (email + temporary password). A parent's login belongs to the guardian record, so it covers **all their children**.
- Parents and students log in on the same login page and land in the **portal**: their children (or themselves) with school, branch, section (e.g. *Junior › MPC › JEE Mains › JEE-A*), and **attendance** (this month and the last 30 days, with the days absent and remarks).
- They ask for **leave** for a student; staff approve it in Attendance.
- They see the **results** and download the **report card** (also the consolidated one) of exams the staff have locked. Open exams stay hidden.
- They see and download the documents whose type is visible in the portal.
- Portal logins have **no staff access at all**; staff pages send them to the portal.

## Endpoints (`/api/v1`)

| Method | Path | Who |
|---|---|---|
| GET | `/portal/me` | portal logins — name, kind, their students |
| GET | `/portal/students/:id` | portal logins — only a linked student (else 404) |
| GET | `/portal/students/:id/attendance?from=&to=` | portal logins, with the Attendance module |
| POST | `/portal/students/:id/leave-requests` | portal logins, with the Attendance module |
| GET | `/portal/students/:id/exams`, `.../exams/:examId` | portal logins, with the Evaluation module — locked exams only |
| GET | `/portal/students/:id/exams/:examId/report-card` | same — PDF |
| GET | `/portal/students/:id/exams/:examId/consolidated-report-card` | same — PDF |
| GET | `/portal/students/:id/documents`, `.../documents/:docId/file` | portal logins — only document types visible in the portal |
| POST | `/students/:id/portal-access` | staff, `students.student.update` at the student's branch; refused for outgoing students — `{ for: STUDENT \| GUARDIAN, guardianId?, email, password }` |
| DELETE | `/students/:id/portal-access/:userId` | same |

## Rules (tested in `test/portal.e2e-spec.ts`)

1. Logins only with the portal module; switching it off closes the portal at once.
2. One login per student and per guardian; a guardian must be linked to the student.
3. A parent sees exactly their guardian record's children; a student only themselves; anything else is 404.
4. Portal logins are refused by every staff endpoint; staff are refused by the portal; staff user lists don't show portal logins.
5. Removing a login stops it at once.

## Later

Login by phone with a one-time code (SMS provider), consent for minors (DPDP), the +2 progress report, notices and fees in the portal, a mobile app.
