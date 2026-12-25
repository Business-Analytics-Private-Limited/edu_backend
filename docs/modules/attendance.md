# Module: attendance (students and staff, leave, devices, alerts, reports)

| | |
|---|---|
| Status | **Built:** daily and period-wise marking, bulk marking, corrections and lock, history; settings per organization and branch, periods, working-day exceptions, shifts; staff check-in / check-out and staff register; leave (staff, parents, students) with approval; CSV import with a check step; biometric devices (JSON API, ZKTeco / eSSL iclock, and devices the server reads over SOAP/XML or JSON); low-attendance alerts; reports with CSV / Excel / PDF; dashboards per role and a super admin overview |
| Code | `apps/attendance/src/modules/attendance/` (Attendance service, its own database) |
| Tables | `attendance_records`, `attendance_settings`, `attendance_periods`, `attendance_working_days`, `attendance_shifts`, `attendance_staff_records`, `attendance_leave_requests`, `attendance_import_runs`, `attendance_devices`, `attendance_device_users`, `attendance_punches`, `attendance_device_polls`, `attendance_alerts`; `organizations.time_zone` |
| Decisions | ADR-0021, **ADR-0039** (and ADR-0018 places, ADR-0019 calendar, ADR-0030 branches) |
| Switched on by | the super admin, per organization (module key `attendance`, needs `academic` and `students`) |
| Talks to other modules through | `StudentLookupService`, `AcademicLookupService`, `StaffLookupService`; events `student.deleting`, `attendance.leave.decided`, `attendance.low`; exports `AttendanceReader` for the portal |

## In plain words

- **Registers.** A teacher opens a section for a day (or a period, when the branch marks per period): every student, Present / Absent / Late / Half day / On leave, with a remark. "Mark all present" fills the register in one go. Each change is a new version; the history of a student's day shows who changed what and why.
- **Lock.** Same-day changes are free. A past day is a correction with a reason. After the lock period (7 days by default) only someone with `attendance.record.unlock` may correct it.
- **Settings.** The organization sets defaults; a branch may override marking mode, weekly off days, lock days, threshold, alert channels and the merge rule. Periods, working-day exceptions and shifts belong to a branch.
- **Staff.** Staff check in and out themselves; a branch admin sees the branch's staff for a day and can mark them.
- **Leave.** Staff ask for their own leave; parents and students ask from the portal. An approver at the branch approves or rejects; approved days become On leave.
- **Import.** Upload rows (admission no, date, status, period, remark). "Check" shows what would be saved and what is wrong; saving keeps the good rows and records the run (ATT-0001 …).
- **Devices.** Add a device to a branch and copy its key (shown once), or use its serial number for ZKTeco / eSSL. Map each device user id to a student or a staff member. Punches become attendance using the shift's rules; unmapped punches wait. Punches closer together than `duplicateWindowMinutes` (default 5) count once. In period mode a punch marks the periods it falls in (up to 15 minutes before the start, late after the period's grace minutes; breaks and lunch don't count).
- **Devices the server reads (PULL).** Some devices don't send punches: give their address (`pullUrl`), user and password, and protocol (`SOAP_XML` or `JSON_REST`). The server reads them every 5 minutes; each try is kept (`/devices/:id/polls`). The address must be a public one: addresses inside the server's own network are refused, when saving and on every read (`adapters/device-request.ts`). With `autoMapByAdmissionNo`, a device user id that equals an admission number is mapped by itself; it is on for a new PULL device unless switched off, and off for devices that push. Leave it off where staff numbers can equal admission numbers.
- **Punch archive.** Raw punches older than 30 days (`PUNCH_RETENTION_DAYS`) move from the database to one file per day (`storage/punches/<organization>/<day>.jsonl`); the attendance they made stays. Days that aren't locked yet are never archived, so a punch arriving late is counted with the day's other punches. Punches waiting for a mapping stay until someone maps them. The device logs screen reads both.
- **Bandh.** Marks a branch's day as HOLIDAY for every student without a mark; marks already made stay. It is for whoever sets the branch's working days (branch admin, principal), and follows the lock: a locked day needs `attendance.record.unlock` and a reason. HOLIDAY doesn't count in the percentage. A holiday can allow biometric (`allowBiometric`, `allowBiometricOnHoliday`): who punches is Present, their section is HOLIDAY.
- **Alerts.** Students under the threshold get one alert per channel per month (APP now; SMS and email are recorded until providers are chosen).
- **Reports.** Daily, monthly register, student %, class summary, staff, defaulters, each downloadable as CSV, Excel or PDF.
- **Dashboards.** Each user sees the widgets their permissions allow (today's students, the trend, staff, their own check-in, pending leave, defaulters, devices). The super admin sees counts per organization, without names.

## Endpoints (`/api/v1`, permission checked at the record's branch)

| Method | Path | Permission |
|---|---|---|
| GET | `/attendance/dashboard` | any staff user |
| GET | `/attendance/roster?classId=&date=&period=` | `attendance.record.view` |
| POST | `/attendance/markings` | `attendance.record.mark` (+ `.correct` for a past day, `.unlock` after the lock) |
| POST | `/attendance/markings/bulk` | `attendance.record.mark` |
| POST | `/attendance/bandh` — `{ branchId, date, reason? }` | `attendance.calendar.update` (+ `attendance.record.unlock` after the lock) |
| GET | `/attendance/history?studentId=&date=&period=` | `attendance.record.view` |
| GET | `/attendance/daily-summary?branchId=&date=` | `attendance.record.view` |
| GET | `/attendance/section-report?classId=&from=&to=` | `attendance.report.view` |
| GET | `/attendance/reports/:kind?…&format=csv\|xlsx\|pdf` | `attendance.report.view` (+ `.export` to download). JSON takes `page` and `pageSize` (100, at most 200) and gives `total`; downloads always have every row |
| GET | `/students/:id/attendance?from=&to=` | `attendance.record.view` |
| GET / PUT | `/attendance/settings?branchId=` | view: any staff user · change: `attendance.policy.update` |
| GET / POST / PATCH / DELETE | `/attendance/periods`, `/attendance/shifts` | change: `attendance.calendar.update` |
| GET / PUT / DELETE | `/attendance/calendar`, `/attendance/working-days` | change: `attendance.calendar.update` |
| GET / POST | `/attendance/staff/me`, `/staff/check-in`, `/staff/check-out` | `attendance.staff.self` |
| GET / POST | `/attendance/staff?branchId=&date=`, `/staff/markings` | `attendance.staff.view` / `.mark` |
| GET / POST | `/attendance/leave-requests`, `/:id/approve`, `/:id/reject`, `/:id/cancel` | `attendance.leave.request` / `.approve` |
| GET / POST / PATCH / DELETE | `/attendance/devices`, `/devices/:id/new-key`, `/device-users`, `/punches` | `attendance.device.*` |
| GET | `/attendance/devices/:id/polls`, `/devices/logs-status?branchId=`, `/punches/archive-days?branchId=` | `attendance.device.view` |
| GET / POST | `/attendance/imports` | `attendance.record.import` |
| GET / POST | `/attendance/alerts`, `/alerts/run` | `attendance.alert.view` / `.update` |
| POST | `/attendance/device-api/punches` | the device's key in `X-Device-Key` |
| GET / POST | `/iclock/cdata`, `/iclock/getrequest`, `/iclock/devicecmd` (no `/api/v1`) | the device's serial number |
| GET | `/super-admin/attendance/overview` | super admin |
| GET / POST | `/portal/students/:id/attendance`, `/portal/students/:id/leave-requests` | the student or their guardian |
| PUT | `/organization/attendance-settings` | `attendance.policy.update` (older screen; prefer `/attendance/settings`) |

## Rules (tested in `test/attendance.e2e-spec.ts`, `test/attendance-module.e2e-spec.ts`, `attendance-rules.spec.ts`)

1. Nothing works unless the organization has the module; switching it off leaves other modules working.
2. Only working days: a branch exception wins over a holiday, which wins over the weekly off days. Never the future; inside an academic year.
3. One current record per student, day and period; changes are versions.
4. Percentage = (present + late + ½ half day) ÷ (present + late + half day + absent); leave and HOLIDAY don't count.
5. Period mode: attended at least half the periods = present (late if late in the first), some = half day, none = absent, all on leave = on leave.
6. Punches with a shift: after start + grace = late; after start + "half day after" = half day; worked less than the minimum = half day; leaving early is noted.
7. Merge: approved leave always stays; MANUAL_WINS keeps a person's mark over a device; BIOMETRIC_WINS lets the device replace it.
8. Alerts: rolling 30 days, at least 5 counted days, once per channel per month.
9. Another organization sees nothing; a branch admin sees and changes only their own branch.

## Settings

`ATTENDANCE_ALERTS=on` in `.env` runs the alert check every hour. Without it, alerts run only from the Alerts screen.

| Setting | What it does | Default |
|---|---|---|
| `BIOMETRIC_AUTO_SYNC` | `off` stops reading PULL devices (and archiving punches) | on |
| `BIOMETRIC_AUTO_SYNC_SECONDS` | How often PULL devices are read (at least 30) | `300` |
| `BIOMETRIC_PRIVATE_URLS` | `on` lets PULL devices have a private address (e.g. 192.168.1.201), for a server standing in the college's own network | off |
| `PUNCH_ARCHIVE_DIR` | Where past punches go; back it up with the databases | `./storage/punches` |
| `PUNCH_RETENTION_DAYS` | Days of punches kept in the database (never less than the lock days) | `30` |
| `SECRETS_KEY` | Encrypts the devices' passwords; set it wherever Attendance runs | — |
