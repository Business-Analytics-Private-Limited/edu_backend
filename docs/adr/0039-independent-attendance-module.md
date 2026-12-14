# ADR-0039: Attendance as an independent module (leave, staff, devices, alerts, reports)

Status: Accepted
Date: 2026-12-03

Extends ADR-0021 (attendance, part 1). Carries out steps 2 and 3 of ADR-0038 (period-wise and biometric attendance).

## Context

ADR-0021 built daily attendance per section. The owner asked for a complete Attendance module that works for School, Intermediate, Degree and Engineering organizations: period-wise marking, staff attendance, leave, a lock period, CSV import, biometric devices, shift rules, low-attendance alerts, reports with downloads, and dashboards for every role, including the super admin. ADR-0024 will later split the backend into services, so the module must not depend on other modules' tables.

## Decision

1. **One module, its own tables.** Everything lives in `src/modules/attendance/` with the tables `attendance_*`. Every table has `organization_id` and the row-security policy; records of a branch store `branch_id`. The super admin switches the module on per organization (`attendance`, needs `academic` and `students`); when it is off every endpoint answers 403 and the dashboard says `enabled: false`.
2. **Other modules are reached only through lookups and events.**
   - Lookups, exported by their owners: `StudentLookupService` (students), `AcademicLookupService` (academic), `StaffLookupService` (users). Attendance never reads `students`, `enrolments`, `classes` or `users` itself.
   - Attendance exports `AttendanceReader` (the portal reads a student's attendance with it) and `LeaveService`.
   - Events (`@nestjs/event-emitter`, in-process for now; ADR-0006's outbox later): `student.deleting` (attendance refuses the delete when records exist), `attendance.leave.decided`, `attendance.low`.
3. **Settings per organization, overridden per branch.** One `attendance_settings` row for the organization (branch empty) and optionally one per branch. Each empty field falls back to the organization's, then to the defaults (DAILY marking, lock after 7 days, threshold 75 %, APP alerts, manual wins). The time zone stays on the organization. `organizations.attendance_correction_days` moved into `lock_days`.
4. **Marking mode is per branch, not per class level.** A branch marks DAILY or per PERIOD (its own periods). In period mode the day's status is worked out from the periods (`dayFromPeriods`). This is simpler than the plan's "per level" choice and fits how a branch's timetable works; a level setting can be added later without changing the records.
5. **Working days:** a branch's exception (extra working day or extra holiday) wins over a holiday, which wins over the weekly off days (the branch's, else the organization's).
6. **Lock period.** Marks older than `lockDays` are locked. `attendance.record.unlock` (branch admins, principals) may still correct them, always with a reason.
7. **Leave.** Staff ask for leave for themselves; parents and students ask from the portal. An approver at the branch approves or rejects; approval marks the passed working days ON_LEAVE where the person was absent or unmarked. Approved leave is never replaced by a device.
8. **Devices.**
   - A device belongs to a branch. It logs in with a key shown once (`<device id>.<secret>`, stored as a SHA-256 hash, compared in constant time) on the JSON API, or with its serial number on the ZKTeco / eSSL "iclock" protocol.
   - Device user ids are mapped to students or staff per branch. Punches are stored raw and deduplicated (device, user, time). Unmapped punches wait and are processed when the mapping is added.
   - A shift (start, end, grace, half day after, early leave, minimum day) turns punches into PRESENT, LATE or HALF_DAY.
   - **Merge rule** per organization or branch: MANUAL_WINS (default: a teacher's mark stays) or BIOMETRIC_WINS.
   - Finding a device by its key or serial number happens before the organization is known, so it uses `forAllOrganizations` for that one lookup, like login. Everything after it runs inside `forOrganization`.
9. **Alerts.** Students under the threshold over the last 30 days (at least 5 counted days) get one alert per channel per month. The sender is pluggable: APP alerts are stored and shown in the portal; SMS and email are recorded as LOGGED until providers are chosen. The hourly run is switched on with `ATTENDANCE_ALERTS=on`; it uses `forAllOrganizations` to list organizations, then works per organization.
10. **Reports** (daily, monthly register, student %, class summary, staff, defaulters) are built once as a table and downloaded as CSV (with a BOM, formula-safe), Excel (exceljs) or PDF (pdfkit); downloading needs `attendance.report.export`.
11. **Permissions.** New: `attendance.record.unlock`, `attendance.record.import`, `attendance.staff.{view,mark,self}`, `attendance.leave.{view,request,approve}`, `attendance.calendar.{view,update}`, `attendance.alert.{view,update}`, `attendance.report.export`. Branch admins now also have `attendance.policy.update`, which reaches only their own branch's settings. The migration adds the new permissions to existing predefined roles that weren't customized.
12. **Faculty** see every section of their branch for now; a "class teacher" link can narrow this later.

## Consequences

- The module can move to its own service (ADR-0024) by turning the lookups into HTTP calls and the events into messages.
- One more dependency, `exceljs`; `@nestjs/event-emitter` is pinned to v3 because later versions are ESM-only and break Jest.
- SMS and email alerts don't reach anyone until providers are added to `alert-sender.ts`.

## Alternatives considered

- **Read other modules' tables directly** (as part 1 did). Rejected: it would block the service split.
- **A separate device gateway service now.** Rejected for v1: the device endpoints are small and live in the module; they can move out with it.
- **Marking mode per class level.** Deferred: see decision 4.
