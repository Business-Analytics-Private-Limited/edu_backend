# EduPlatform API reference

Every endpoint of the API in the order people use it, who may call it, and a real sample response. The same list is in
a playground and two files you can import:

- **Playground**: http://localhost:3000/api/playground while the backend runs. Pick a flow, open a step, see the recorded request and answer, or switch to *Live server* and send it.
- [`EduPlatform.postman_collection.json`](EduPlatform.postman_collection.json): **Postman** → Import. Set `baseUrl`, run *Log in*, and the token is used by every request. Folders follow the flows below; each request has its sample response saved as an example.
- [`openapi.json`](openapi.json): **Swagger / OpenAPI 3**. Open it in https://editor.swagger.io, import it into Postman or Insomnia, or generate a client. The running gateway serves the same document (without the examples) at http://localhost:3000/api/docs.

All calls go to the gateway (`http://localhost:3000`). Send `Authorization: Bearer <accessToken>` from a login. Errors look like
`{ "statusCode": 403, "message": "You don't have permission to do this", "error": "Forbidden" }`.
Ids are UUIDv7, dates are `YYYY-MM-DD`, times are ISO 8601 in UTC. Lists in the samples are cut to three rows.

**239 endpoints** in 13 flows. To record the samples again: see [How these files are made](#how-these-files-are-made).

## Contents

1. [Set up an organization](#1-set-up-an-organization) (24): Super admin
2. [Log in and see who you are](#2-log-in-and-see-who-you-are) (9): Everyone
3. [Build the academic year](#3-build-the-academic-year) (36): Organization admin
4. [Add staff and roles](#4-add-staff-and-roles) (23): Organization admin
5. [Admit students](#5-admit-students) (26): Organization or branch admin, DTP operator
6. [Mark daily attendance](#6-mark-daily-attendance) (24): Faculty, branch admin
7. [Staff check-in and leave](#7-staff-check-in-and-leave) (14): Staff, branch admin
8. [Connect a biometric device](#8-connect-a-biometric-device) (14): Branch admin, the device
9. [Run an exam](#9-run-an-exam) (26): Principal or admin, faculty
10. [Print report cards](#10-print-report-cards) (14): Principal or admin
11. [Public exams and progress reports (+2)](#11-public-exams-and-progress-reports-2) (12): Principal or admin of an Intermediate college
12. [Parents and students in the portal](#12-parents-and-students-in-the-portal) (14): Staff give the login; parents and students use it
13. [Move to the next year](#13-move-to-the-next-year) (8): Organization admin or principal

## 1. Set up an organization

**Super admin.** EduPlatform staff log in, create the organization with its type, branches and first admin, and switch its modules on (step 5, once per module: academic, students, attendance, evaluation, portal). Nothing else works before this. A password from the seed is temporary: change it first.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/auth/super-admin/login` | Log in as the super admin | Anyone (no login) |
| 2 | `POST` | `/api/v1/auth/change-password` | Change your password | Any logged-in user |
| 3 | `POST` | `/api/v1/super-admin/organizations` | Create an organization with its first admin and branches | Platform super admin |
| 4 | `GET` | `/api/v1/super-admin/modules` | List modules | Platform super admin |
| 5 | `PUT` | `/api/v1/super-admin/organizations/{id}/modules/{moduleKey}` | Switch a module on or off for an organization | Platform super admin |
| 6 | `GET` | `/api/v1/super-admin/organizations/{id}` | Get an organization | Platform super admin |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/dashboard` | Super admin dashboard | Platform super admin |
| `GET` | `/api/v1/super-admin/organizations` | List organizations | Platform super admin |
| `PATCH` | `/api/v1/super-admin/organizations/{id}` | Edit an organization | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/branches` | Add a branch to an organization | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/branches/{branchId}/deactivate` | Deactivate a branch | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/branches/{branchId}/activate` | Activate a branch | Platform super admin |
| `DELETE` | `/api/v1/super-admin/organizations/{id}/branches/{branchId}` | Delete an unused branch | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/suspend` | Suspend an organization | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/activate` | Activate an organization | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/admins/{userId}/reset-password` | Reset an organization admin's password | Platform super admin |
| `GET` | `/api/v1/super-admin/permissions` | Every permission on the platform | Platform super admin |
| `GET` | `/api/v1/super-admin/predefined-roles` | List predefined roles | Platform super admin |
| `POST` | `/api/v1/super-admin/predefined-roles` | Create a predefined role | Platform super admin |
| `PUT` | `/api/v1/super-admin/predefined-roles/{key}` | Change a predefined role's permissions | Platform super admin |
| `POST` | `/api/v1/super-admin/predefined-roles/{key}/reset` | Reset a predefined role to its defaults | Platform super admin |
| `DELETE` | `/api/v1/super-admin/predefined-roles/{key}` | Delete a predefined role you created | Platform super admin |
| `GET` | `/api/v1/super-admin/attendance/overview` | Attendance across every organization | Platform super admin |
| `GET` | `/api/v1/super-admin/audit-logs` | The platform audit log | Platform super admin |

<details><summary><code>POST /api/v1/auth/super-admin/login</code></summary>

Request: `POST /api/v1/auth/super-admin/login`

```json
{
  "email": "superadmin@eduplatform.local",
  "password": "ChangeMe@12345"
}
```

Response `200`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5…",
  "user": {
    "id": "01a2a70e-4bf6-7b90-9d65-20aae6415d54",
    "name": "Super Admin",
    "email": "superadmin@eduplatform.local",
    "type": "super_admin",
    "mustChangePassword": true
  }
}
```

Request: `POST /api/v1/auth/super-admin/login`

```json
{
  "email": "superadmin@eduplatform.local",
  "password": "ChangeMe@12345-New1"
}
```

Response `401`:

```json
{
  "statusCode": 401,
  "message": "Enter the 6-digit code from your authenticator app",
  "twoFactorRequired": true
}
```

</details>

<details><summary><code>POST /api/v1/auth/change-password</code></summary>

Request: `POST /api/v1/auth/change-password`

```json
{
  "currentPassword": "ChangeMe@12345",
  "newPassword": "ChangeMe@12345-New1"
}
```

Response `200`:

```json
{
  "changed": true
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations</code></summary>

Request: `POST /api/v1/super-admin/organizations`

```json
{
  "name": "Sri Vidya Junior College",
  "slug": "sri-vidya",
  "code": "SVJC",
  "type": "INTERMEDIATE",
  "contactName": "K. Ramesh",
  "contactEmail": "office@srividya.example",
  "contactPhone": "9848012345",
  "admin": {
    "name": "Lakshmi Prasad",
    "email": "admin@srividya.example",
    "password": "Admin@12345"
  },
  "branches": [
    {
      "name": "KPHB Campus",
      "code": "KPHB"
    },
    {
      "name": "Ameerpet Campus",
      "code": "AMP"
    }
  ]
}
```

Response `201`:

```json
{
  "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Sri Vidya Junior College",
  "slug": "sri-vidya",
  "code": "SVJC",
  "type": "INTERMEDIATE",
  "contactName": "K. Ramesh",
  "contactEmail": "office@srividya.example",
  "contactPhone": "9848012345",
  "status": "ACTIVE",
  "levelNames": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ],
  "weeklyOffDays": [
    0
  ],
  "timeZone": "Asia/Kolkata",
  "admissionNumbering": "MANUAL",
  "admissionNoPattern": null,
  "createdAt": "2026-12-24T07:57:48.497Z",
  "updatedAt": "2026-12-24T07:57:48.497Z",
  "admin": {
    "id": "01a2a70e-66be-7872-bb69-39d52f461142",
    "name": "Lakshmi Prasad",
    "email": "admin@srividya.example"
  }
}
```

</details>

<details><summary><code>GET /api/v1/super-admin/modules</code></summary>

Request: `GET /api/v1/super-admin/modules`

Response `200`:

```json
[
  {
    "key": "academic",
    "name": "Academic",
    "description": "Academic years, year / group / section structure, subjects, holidays",
    "dependsOn": [],
    "sortOrder": 1
  },
  {
    "key": "students",
    "name": "Students",
    "description": "Admissions, student profiles, guardians, documents, promotion",
    "dependsOn": [
      "academic"
    ],
    "sortOrder": 2
  },
  {
    "key": "attendance",
    "name": "Attendance",
    "description": "Manual and biometric attendance, corrections, reports",
    "dependsOn": [
      "academic",
      "students"
    ],
    "sortOrder": 3
  }
]
```

</details>

<details><summary><code>PUT /api/v1/super-admin/organizations/{id}/modules/{moduleKey}</code></summary>

Request: `PUT /api/v1/super-admin/organizations/01a2a70e-6650-7fd0-81e2-5da349bc8595/modules/academic`

```json
{
  "enabled": true
}
```

Response `200`:

```json
{
  "moduleKey": "academic",
  "enabled": true
}
```

</details>

<details><summary><code>GET /api/v1/super-admin/organizations/{id}</code></summary>

Request: `GET /api/v1/super-admin/organizations/01a2a70e-6650-7fd0-81e2-5da349bc8595`

Response `200`:

```json
{
  "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Sri Vidya Junior College",
  "slug": "sri-vidya",
  "code": "SVJC",
  "type": "INTERMEDIATE",
  "contactName": "K. Ramesh",
  "contactEmail": "office@srividya.example",
  "contactPhone": "9848012399",
  "status": "ACTIVE",
  "levelNames": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ],
  "weeklyOffDays": [
    0
  ],
  "timeZone": "Asia/Kolkata",
  "admissionNumbering": "MANUAL",
  "admissionNoPattern": null,
  "createdAt": "2026-12-24T07:57:48.497Z",
  "updatedAt": "2026-12-24T07:57:48.789Z",
  "_count": {
    "users": 1,
    "branches": 2,
    "roles": 9,
    "classes": 3
  },
  "admins": [
    {
      "id": "01a2a70e-66be-7872-bb69-39d52f461142",
      "name": "Lakshmi Prasad",
      "email": "admin@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null
    }
  ],
  "branches": [
    {
      "id": "01a2a70e-66e4-7540-9d43-820028298b74",
      "name": "Ameerpet Campus",
      "code": "AMP",
      "status": "ACTIVE"
    },
    {
      "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "name": "KPHB Campus",
      "code": "KPHB",
      "status": "ACTIVE"
    }
  ],
  "modules": [
    {
      "key": "academic",
      "name": "Academic",
      "description": "Academic years, year / group / section structure, subjects, holidays",
      "dependsOn": [],
      "sortOrder": 1,
      "enabled": true
    },
    {
      "key": "students",
      "name": "Students",
      "description": "Admissions, student profiles, guardians, documents, promotion",
      "dependsOn": [
        "academic"
      ],
      "sortOrder": 2,
      "enabled": true
    },
    {
      "key": "attendance",
      "name": "Attendance",
      "description": "Manual and biometric attendance, corrections, reports",
      "dependsOn": [
        "academic",
        "students"
      ],
      "sortOrder": 3,
      "enabled": true
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/super-admin/dashboard</code></summary>

Request: `GET /api/v1/super-admin/dashboard`

Response `200`:

```json
{
  "organizations": {
    "total": 0,
    "active": 0,
    "suspended": 0
  },
  "users": 0,
  "branches": 0,
  "recentOrganizations": []
}
```

</details>

<details><summary><code>GET /api/v1/super-admin/organizations</code></summary>

Request: `GET /api/v1/super-admin/organizations`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "name": "Sri Vidya Junior College",
      "slug": "sri-vidya",
      "code": "SVJC",
      "type": "INTERMEDIATE",
      "contactName": "K. Ramesh",
      "contactEmail": "office@srividya.example",
      "contactPhone": "9848012345",
      "status": "ACTIVE",
      "levelNames": [
        "Year",
        "Group",
        "Stream",
        "Section"
      ],
      "weeklyOffDays": [
        0
      ],
      "timeZone": "Asia/Kolkata",
      "admissionNumbering": "MANUAL",
      "admissionNoPattern": null,
      "createdAt": "2026-12-24T07:57:48.497Z",
      "updatedAt": "2026-12-24T07:57:48.497Z",
      "_count": {
        "users": 1,
        "branches": 2
      }
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

</details>

<details><summary><code>PATCH /api/v1/super-admin/organizations/{id}</code></summary>

Request: `PATCH /api/v1/super-admin/organizations/01a2a70e-6650-7fd0-81e2-5da349bc8595`

```json
{
  "contactPhone": "9848012399"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Sri Vidya Junior College",
  "slug": "sri-vidya",
  "code": "SVJC",
  "type": "INTERMEDIATE",
  "contactName": "K. Ramesh",
  "contactEmail": "office@srividya.example",
  "contactPhone": "9848012399",
  "status": "ACTIVE",
  "levelNames": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ],
  "weeklyOffDays": [
    0
  ],
  "timeZone": "Asia/Kolkata",
  "admissionNumbering": "MANUAL",
  "admissionNoPattern": null,
  "createdAt": "2026-12-24T07:57:48.497Z",
  "updatedAt": "2026-12-24T07:57:48.789Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a70e-6650-7fd0-81e2-5da349bc8595/branches`

```json
{
  "name": "Dilsukhnagar Campus",
  "code": "DSNR"
}
```

Response `201`:

```json
{
  "id": "01a2a70e-678e-74e1-995d-b159eeaffec5",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:57:48.814Z",
  "updatedAt": "2026-12-24T07:57:48.814Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches/{branchId}/deactivate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a70e-6650-7fd0-81e2-5da349bc8595/branches/01a2a70e-678e-74e1-995d-b159eeaffec5/deactivate`

Response `200`:

```json
{
  "id": "01a2a70e-678e-74e1-995d-b159eeaffec5",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "INACTIVE",
  "createdAt": "2026-12-24T07:57:48.814Z",
  "updatedAt": "2026-12-24T07:57:48.859Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches/{branchId}/activate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a70e-6650-7fd0-81e2-5da349bc8595/branches/01a2a70e-678e-74e1-995d-b159eeaffec5/activate`

Response `200`:

```json
{
  "id": "01a2a70e-678e-74e1-995d-b159eeaffec5",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:57:48.814Z",
  "updatedAt": "2026-12-24T07:57:48.883Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/super-admin/organizations/{id}/branches/{branchId}</code></summary>

Request: `DELETE /api/v1/super-admin/organizations/01a2a70e-6650-7fd0-81e2-5da349bc8595/branches/01a2a70e-678e-74e1-995d-b159eeaffec5`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/suspend</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a70e-682c-7df1-ae8d-eba40926c605/suspend`

Response `200`:

```json
{
  "id": "01a2a70e-682c-7df1-ae8d-eba40926c605",
  "name": "Little Flower High School",
  "slug": "little-flower",
  "code": "LFHS",
  "type": "SCHOOL",
  "contactName": null,
  "contactEmail": null,
  "contactPhone": null,
  "status": "SUSPENDED",
  "levelNames": [
    "Class",
    "Section"
  ],
  "weeklyOffDays": [
    0
  ],
  "timeZone": "Asia/Kolkata",
  "admissionNumbering": "MANUAL",
  "admissionNoPattern": null,
  "createdAt": "2026-12-24T07:57:48.972Z",
  "updatedAt": "2026-12-24T07:57:50.774Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/activate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a70e-682c-7df1-ae8d-eba40926c605/activate`

Response `200`:

```json
{
  "id": "01a2a70e-682c-7df1-ae8d-eba40926c605",
  "name": "Little Flower High School",
  "slug": "little-flower",
  "code": "LFHS",
  "type": "SCHOOL",
  "contactName": null,
  "contactEmail": null,
  "contactPhone": null,
  "status": "ACTIVE",
  "levelNames": [
    "Class",
    "Section"
  ],
  "weeklyOffDays": [
    0
  ],
  "timeZone": "Asia/Kolkata",
  "admissionNumbering": "MANUAL",
  "admissionNoPattern": null,
  "createdAt": "2026-12-24T07:57:48.972Z",
  "updatedAt": "2026-12-24T07:57:50.781Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/admins/{userId}/reset-password</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a70e-682c-7df1-ae8d-eba40926c605/admins/01a2a70e-688d-7ab1-b491-c73ef38d45b5/reset-password`

Response `200`:

```json
{
  "user": {
    "id": "01a2a70e-688d-7ab1-b491-c73ef38d45b5",
    "name": "Mary Joseph",
    "email": "admin@littleflower.example"
  },
  "temporaryPassword": "fQRV-3vYU-2yTg"
}
```

</details>

<details><summary><code>GET /api/v1/super-admin/permissions</code></summary>

Request: `GET /api/v1/super-admin/permissions`

Response `200`:

```json
[
  {
    "key": "platform.organization",
    "module": null,
    "group": "Organization",
    "label": "Organization details",
    "actions": [
      "view",
      "update"
    ]
  },
  {
    "key": "platform.branch",
    "module": null,
    "group": "Organization",
    "label": "Branches",
    "actions": [
      "view",
      "update"
    ]
  },
  {
    "key": "access.user",
    "module": null,
    "group": "Users and roles",
    "label": "Users",
    "actions": [
      "view",
      "create",
      "update"
    ]
  }
]
```

</details>

<details><summary><code>GET /api/v1/super-admin/predefined-roles</code></summary>

Request: `GET /api/v1/super-admin/predefined-roles`

Response `200`:

```json
[
  {
    "key": "org_admin",
    "name": "Organization admin",
    "description": "Full access to everything in the organization",
    "permissions": [
      "platform.organization.view",
      "platform.organization.update",
      "platform.branch.view",
      "platform.branch.update",
      "access.user.view",
      "access.user.create",
      "access.user.update",
      "access.role.view",
      "access.role.create",
      "access.role.update",
      "access.role.delete",
      "audit.log.view",
      "academic.year.view",
      "academic.year.create",
      "academic.year.update",
      "academic.year.delete",
      "academic.structure.view",
      "academic.structure.create",
      "academic.structure.update",
      "academic.structure.delete",
      "academic.subject.view",
      "academic.subject.create",
      "academic.subject.update",
      "academic.subject.delete",
      "academic.calendar.view",
      "academic.calendar.create",
      "academic.calendar.update",
      "academic.calendar.delete",
      "students.student.view",
      "students.student.create",
      "students.student.update",
      "students.student.delete",
      "students.student.import",
      "students.student.export",
      "students.sensitive.view",
      "students.enrolment.promote",
      "students.enrolment.transfer",
      "students.document.view",
      "students.document.create",
      "students.document.update",
      "students.document.delete",
      "students.settings.view",
      "students.settings.update",
      "attendance.record.view",
      "attendance.record.mark",
      "attendance.record.correct",
      "attendance.record.unlock",
      "attendance.record.import",
      "attendance.staff.view",
      "attendance.staff.mark",
      "attendance.staff.self",
      "attendance.leave.view",
      "attendance.leave.request",
      "attendance.leave.approve",
      "attendance.calendar.view",
      "attendance.calendar.update",
      "attendance.alert.view",
      "attendance.alert.update",
      "attendance.policy.view",
      "attendance.policy.update",
      "attendance.device.view",
      "attendance.device.create",
      "attendance.device.update",
      "attendance.device.delete",
      "attendance.report.view",
      "attendance.report.export",
      "evaluation.settings.view",
      "evaluation.settings.update",
      "evaluation.exam.view",
      "evaluation.exam.create",
      "evaluation.exam.update",
      "evaluation.exam.delete",
      "evaluation.marks.view",
      "evaluation.marks.enter",
      "evaluation.marks.import",
      "imports.job.view"
    ],
    "assignable": true,
    "builtIn": true,
    "sortOrder": 1,
    "updatedAt": "2026-12-24T07:57:42.845Z",
    "customizedIn": 0
  },
  {
    "key": "director",
    "name": "Director",
    "description": "Sees everything in every branch, with filters by branch, class, group, stream and section",
    "permissions": [
      "platform.organization.view",
      "platform.branch.view",
      "access.user.view",
      "access.role.view",
      "audit.log.view",
      "academic.year.view",
      "academic.structure.view",
      "academic.subject.view",
      "academic.calendar.view",
      "students.student.view",
      "students.sensitive.view",
      "students.document.view",
      "students.settings.view",
      "attendance.record.view",
      "attendance.staff.view",
      "attendance.leave.view",
      "attendance.calendar.view",
      "attendance.alert.view",
      "attendance.policy.view",
      "attendance.device.view",
      "attendance.report.view",
      "evaluation.settings.view",
      "evaluation.exam.view",
      "evaluation.marks.view",
      "imports.job.view",
      "platform.branch.update",
      "students.student.export",
      "attendance.report.export",
      "attendance.staff.self"
    ],
    "assignable": true,
    "builtIn": true,
    "sortOrder": 2,
    "updatedAt": "2026-12-24T07:57:42.847Z",
    "customizedIn": 0
  },
  {
    "key": "principal",
    "name": "Principal",
    "description": "Runs a branch: academics, students, promotion and attendance",
    "permissions": [
      "platform.organization.view",
      "platform.branch.view",
      "access.user.view",
      "access.user.create",
      "access.user.update",
      "access.role.view",
      "audit.log.view",
      "academic.year.view",
      "academic.structure.view",
      "academic.structure.create",
      "academic.structure.update",
      "academic.structure.delete",
      "academic.subject.view",
      "academic.calendar.view",
      "academic.calendar.create",
      "academic.calendar.update",
      "academic.calendar.delete",
      "students.student.view",
      "students.student.create",
      "students.student.update",
      "students.student.import",
      "students.student.export",
      "students.sensitive.view",
      "students.enrolment.transfer",
      "students.document.view",
      "students.document.create",
      "students.document.update",
      "students.document.delete",
      "attendance.record.view",
      "attendance.record.mark",
      "attendance.record.correct",
      "attendance.record.unlock",
      "attendance.record.import",
      "attendance.policy.view",
      "attendance.policy.update",
      "attendance.device.view",
      "attendance.device.create",
      "attendance.device.update",
      "attendance.device.delete",
      "attendance.report.view",
      "attendance.report.export",
      "attendance.staff.view",
      "attendance.staff.mark",
      "attendance.staff.self",
      "attendance.leave.view",
      "attendance.leave.request",
      "attendance.leave.approve",
      "attendance.calendar.view",
      "attendance.calendar.update",
      "attendance.alert.view",
      "attendance.alert.update",
      "imports.job.view",
      "evaluation.exam.view",
      "evaluation.marks.view",
      "evaluation.marks.enter",
      "evaluation.marks.import",
      "students.enrolment.promote",
      "students.settings.view",
      "evaluation.settings.view",
      "evaluation.exam.create",
      "evaluation.exam.update",
      "evaluation.exam.delete"
    ],
    "assignable": true,
    "builtIn": true,
    "sortOrder": 3,
    "updatedAt": "2026-12-24T07:57:42.849Z",
    "customizedIn": 0
  }
]
```

</details>

<details><summary><code>POST /api/v1/super-admin/predefined-roles</code></summary>

Request: `POST /api/v1/super-admin/predefined-roles`

```json
{
  "name": "Exam cell",
  "description": "Enters marks and prints report cards",
  "permissions": [
    "evaluation.exam.view",
    "evaluation.marks.enter"
  ]
}
```

Response `201`:

```json
{
  "key": "exam_cell",
  "name": "Exam cell",
  "description": "Enters marks and prints report cards",
  "permissions": [
    "evaluation.exam.view",
    "evaluation.marks.enter"
  ],
  "assignable": true,
  "builtIn": false,
  "sortOrder": 10,
  "updatedAt": "2026-12-24T07:57:48.435Z",
  "customizedIn": 0
}
```

</details>

<details><summary><code>PUT /api/v1/super-admin/predefined-roles/{key}</code></summary>

Request: `PUT /api/v1/super-admin/predefined-roles/exam_cell`

```json
{
  "permissions": [
    "evaluation.exam.view",
    "evaluation.marks.enter",
    "students.student.view"
  ]
}
```

Response `200`:

```json
{
  "key": "exam_cell",
  "name": "Exam cell",
  "description": "Enters marks and prints report cards",
  "permissions": [
    "evaluation.exam.view",
    "evaluation.marks.enter",
    "students.student.view"
  ],
  "assignable": true,
  "builtIn": false,
  "sortOrder": 10,
  "updatedAt": "2026-12-24T07:57:48.451Z",
  "customizedIn": 0
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/predefined-roles/{key}/reset</code></summary>

Request: `POST /api/v1/super-admin/predefined-roles/junior_faculty/reset`

Response `200`:

```json
{
  "key": "junior_faculty",
  "name": "Junior faculty",
  "description": "Teaches and marks attendance",
  "permissions": [
    "platform.branch.view",
    "academic.year.view",
    "academic.structure.view",
    "academic.subject.view",
    "academic.calendar.view",
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark",
    "attendance.calendar.view",
    "attendance.staff.self",
    "attendance.leave.request",
    "evaluation.exam.view",
    "evaluation.marks.view",
    "evaluation.marks.enter"
  ],
  "assignable": true,
  "builtIn": true,
  "sortOrder": 6,
  "updatedAt": "2026-12-24T07:57:48.471Z",
  "customizedIn": 0
}
```

</details>

<details><summary><code>DELETE /api/v1/super-admin/predefined-roles/{key}</code></summary>

Request: `DELETE /api/v1/super-admin/predefined-roles/exam_cell`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/super-admin/attendance/overview</code></summary>

Request: `GET /api/v1/super-admin/attendance/overview`

Response `200`:

```json
{
  "organizations": [
    {
      "id": "01a2a70e-682c-7df1-ae8d-eba40926c605",
      "name": "Little Flower High School",
      "type": "SCHOOL",
      "status": "ACTIVE",
      "enabled": true,
      "branches": 1,
      "today": "2026-12-24",
      "studentsMarked": 0,
      "sectionsMarked": 0,
      "percentage": null,
      "staffPresent": 0,
      "devices": 0,
      "devicesOnline": 0,
      "lastPunchAt": null,
      "alertsLast30Days": 0,
      "pendingLeave": 0
    },
    {
      "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "name": "Sri Vidya Junior College",
      "type": "INTERMEDIATE",
      "status": "ACTIVE",
      "enabled": true,
      "branches": 2,
      "today": "2026-12-24",
      "studentsMarked": 2,
      "sectionsMarked": 1,
      "percentage": 100,
      "staffPresent": 1,
      "devices": 2,
      "devicesOnline": 2,
      "lastPunchAt": "2026-12-24T07:58:57.145Z",
      "alertsLast30Days": 0,
      "pendingLeave": 0
    },
    {
      "id": "01a2a70e-68d4-7bd3-b116-e8dbb227f9b7",
      "name": "Vignan Degree College",
      "type": "DEGREE",
      "status": "ACTIVE",
      "enabled": false,
      "branches": 1
    }
  ],
  "totals": {
    "organizations": 3,
    "withAttendance": 2,
    "studentsMarkedToday": 2,
    "devices": 2,
    "devicesOnline": 2
  }
}
```

</details>

<details><summary><code>GET /api/v1/super-admin/audit-logs</code></summary>

Request: `GET /api/v1/super-admin/audit-logs?page=1&pageSize=3`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a70f-f4ae-7b83-9930-de325880ac53",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a2a70e-4bf6-7b90-9d65-20aae6415d54",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "login",
      "entity": "super_admin",
      "entityId": "01a2a70e-4bf6-7b90-9d65-20aae6415d54",
      "details": {
        "ip": "127.0.0.1"
      },
      "createdAt": "2026-12-24T07:59:30.478Z",
      "organizationName": null
    },
    {
      "id": "01a2a70f-7ae7-7e72-b87f-fdc2a0770b35",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a2a70e-4bf6-7b90-9d65-20aae6415d54",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "two-step login on",
      "entity": "super_admin",
      "entityId": "01a2a70e-4bf6-7b90-9d65-20aae6415d54",
      "details": null,
      "createdAt": "2026-12-24T07:58:59.303Z",
      "organizationName": null
    },
    {
      "id": "01a2a70f-7ab8-7272-970a-3498f7bc3504",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a2a70e-4bf6-7b90-9d65-20aae6415d54",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "two-step login setup",
      "entity": "super_admin",
      "entityId": "01a2a70e-4bf6-7b90-9d65-20aae6415d54",
      "details": null,
      "createdAt": "2026-12-24T07:58:59.256Z",
      "organizationName": null
    }
  ],
  "total": 262,
  "page": 1,
  "pageSize": 3
}
```

</details>

## 2. Log in and see who you are

**Everyone.** Staff, parents and students log in at the same address. A temporary password must be changed before anything else. /auth/me lists the roles, permissions and modules that decide which screens a person sees.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/auth/login` | Log in (staff, parents, students) | Anyone (no login) |
| 2 | `POST` | `/api/v1/auth/change-password` | Change your password | Any logged-in user |
| 3 | `GET` | `/api/v1/auth/me` | Who is logged in, with permissions and modules | Any logged-in user |
| 4 | `GET` | `/api/v1/dashboard` | Dashboard of the organization | Any staff user of the organization |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `POST` | `/api/v1/auth/logout` | Log out (ends this session) | Any logged-in user |
| `POST` | `/api/v1/auth/two-factor/setup` | Start two-factor setup (super admin) | Platform super admin |
| `GET` | `/api/v1/auth/two-factor/pending` | QR code and secret for the authenticator app | Platform super admin |
| `POST` | `/api/v1/auth/two-factor/enable` | Turn two-factor login on | Platform super admin |
| `POST` | `/api/v1/auth/two-factor/disable` | Turn two-factor login off | Platform super admin |

<details><summary><code>POST /api/v1/auth/login</code></summary>

Request: `POST /api/v1/auth/login`

```json
{
  "email": "admin@srividya.example",
  "password": "Admin@12345"
}
```

Response `200`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5…",
  "user": {
    "id": "01a2a70e-66be-7872-bb69-39d52f461142",
    "name": "Lakshmi Prasad",
    "email": "admin@srividya.example",
    "type": "user",
    "kind": "staff",
    "organization": {
      "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "name": "Sri Vidya Junior College"
    },
    "roleNames": [
      "Organization admin"
    ],
    "mustChangePassword": true
  }
}
```

</details>

<details><summary><code>GET /api/v1/auth/me</code></summary>

Request: `GET /api/v1/auth/me`

Response `200`:

```json
{
  "type": "super_admin",
  "id": "01a2a70e-4bf6-7b90-9d65-20aae6415d54",
  "name": "Super Admin",
  "email": "superadmin@eduplatform.local",
  "sessionId": "1ce7a828-b63b-4ac1-8f0e-2e0e086cb8f8",
  "mustChangePassword": false,
  "twoFactor": "off",
  "organizationId": null,
  "kind": null,
  "studentIds": [],
  "roleNames": [],
  "permissions": [],
  "grants": [],
  "isOrganizationAdmin": false,
  "enabledModules": []
}
```

Request: `GET /api/v1/auth/me`

Response `401`:

```json
{
  "message": "Unauthorized",
  "error": "Unauthorized",
  "statusCode": 401
}
```

</details>

<details><summary><code>GET /api/v1/dashboard</code></summary>

Request: `GET /api/v1/dashboard`

Response `200`:

```json
{
  "branches": 2,
  "inactiveBranches": 0,
  "users": 1,
  "activeUsers": 1,
  "roles": 9,
  "students": {
    "current": 0,
    "outgoing": 0
  }
}
```

</details>

<details><summary><code>POST /api/v1/auth/logout</code></summary>

Request: `POST /api/v1/auth/logout`

Response `200`:

```json
{
  "loggedOut": true
}
```

</details>

<details><summary><code>POST /api/v1/auth/two-factor/setup</code></summary>

Request: `POST /api/v1/auth/two-factor/setup`

Response `200`:

```json
{
  "secret": "OMHSE4BCFMWACOBX",
  "otpauthUrl": "otpauth://totp/EduPlatform:superadmin%40eduplatform.local?secret=OMHSE4BCFMWACOBX&period=30&digits=6&algorithm=SHA1&issuer=EduPlatform",
  "qrCode": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOQAAADkCAYAAACIV4iNAAAAAklEQVR4AewaftIAAAwoSURBVO3BQW7kWhLAQFLw/a/M8TJXDxBU5dZ8ZIT9Yq31Chdrrde4WGu9xsVa6zUu1lqvcbHWeo2LtdZrXKy1XuNirfUaF2ut17hYa73GxVrrNS7WWq9xsdZ6jYu11mtcrLVe44eHVP5SxYnKScWJyhMVk8odFU+ofFLFicoTFZPKVHGiMlVMKn+p4omLtdZrXKy1XuNirfUaP3xYxSepPFExqZxU3KEyqZxUnKicVEwqU8UdKlPFpHJHxaRyonKi8kkVn6TySRdrrde4WGu9xsVa6zV++DKVOyruUPkklanijor/Zyp3VJxUTCpTxR0qn6RyR8U3Xay1XuNirfUaF2ut1/jhP6bijooTlb9UcaIyVUwqT1RMKlPFpDJVnFRMKicVJxX/JRdrrde4WGu9xsVa6zV++I9TmSomlaliqphUpopJZaqYVE4qJpUTlTsqJpVJ5S9VTConFf9lF2ut17hYa73GxVrrNX74soq/pDJV3KFyh8qJylQxqdxRcYfKScUdKicqJxWTyonKVPFJFW9ysdZ6jYu11mtcrLVe44cPU/mXKiaVqeKkYlKZKiaVqWJS+SaVqeIOlaliUpkqJpWpYlK5o2JSOVGZKk5U3uxirfUaF2ut17hYa73GDw9V/D9RmSruUJkqJpWpYlL5pIo7VE5U/lLFpDJVPFHx/+RirfUaF2ut17hYa73GDw+pTBWTyidVTBV3VJyoTBWTyidVTConKp9UMamcqEwVd6icVEwqT6h8UsU3Xay1XuNirfUaF2ut17BffJDKHRWTylRxonJHxaRyR8UdKlPFpDJVPKEyVdyh8kTFHSonFZPKScWkclIxqUwVk8pU8UkXa63XuFhrvcbFWus1fviwikllqjipmFSmipOKSeWOijtUnqiYVO6oOFGZKiaVqeIJlTsqTlTuUDmpmFTuqJhUpoonLtZar3Gx1nqNi7XWa9gvHlB5omJSmSomlaniROWTKj5J5YmKJ1SmihOVk4o7VKaKE5V/qWJSmSqeuFhrvcbFWus1LtZar/HDl1VMKpPKVDGpfFPFpPJJKicVT6hMFXdUTCpTxUnFpDJVTCp3qEwVk8pUMalMFScqU8Wk8k0Xa63XuFhrvcbFWus1fvjHKk4qnqiYVD5JZao4qThRmSqeULmjYlJ5QuWk4qRiUjlR+SSVk4pPulhrvcbFWus1LtZar2G/+EMqU8WJyh0Vk8pUMalMFZ+kclJxh8pJxYnKExV3qJxUTCpTxYnKVHGHylRxonJS8cTFWus1LtZar3Gx1noN+8UXqdxRcaJyUvGEylRxojJVPKEyVTyhMlXcoXJSMancUXGiMlXcofJNFZ90sdZ6jYu11mtcrLVew37xh1SeqJhUnqg4UbmjYlI5qXhC5aRiUpkqJpWTik9SmSpOVE4qJpWTihOVk4pPulhrvcbFWus1LtZar2G/+CCVqWJSuaPiDpU7Ku5QuaPiROWkYlKZKr5J5aRiUpkqJpWp4pNU7qi4Q2Wq+KSLtdZrXKy1XuNirfUa9osHVKaKE5VPqrhD5Zsq/pLKExWTyknFHSpTxaTyRMUdKlPFpDJV/KWLtdZrXKy1XuNirfUa9osvUjmpuENlqrhD5YmKSeWk4pNUpoonVJ6ouENlqphUpoonVO6ouENlqnjiYq31Ghdrrde4WGu9hv3ig1ROKiaVqWJSuaNiUpkq7lD5popJ5ZMqJpWTijtUTipOVKaKE5WTihOVqeJE5Y6KJy7WWq9xsdZ6jYu11mv88MdUpopJZaq4Q+UJlanik1S+qeKkYlKZVO6ouENlqphUpoqTik9SmSomlW+6WGu9xsVa6zUu1lqvYb94QGWquEPlkyo+SWWqeELlTSqeUJkqJpWpYlKZKiaVqWJS+aaKE5Wp4omLtdZrXKy1XuNirfUaPzxUMamcVJxU3KEyqTxRcYfKVDGpTBWTyh0Vd6hMFZPKVDGp3KEyVZxUTCpPVNyhMlWcqHzTxVrrNS7WWq9xsdZ6jR8eUrlD5Q6VqeKk4g6Vk4onKu6omFROVKaKE5WpYlKZKiaVqeJE5V9SmSpOVO6o+KSLtdZrXKy1XuNirfUaPzxUMalMFZPKHRVPqEwVU8UnqdxR8UTFN6mcqEwVU8UdKlPFExVPVEwq33Sx1nqNi7XWa1ystV7jhz9WMalMKt+kMlVMKp9UMak8ofJExR0Vk8qJyh0VJypTxYnKJ6lMFZPKVPHExVrrNS7WWq9xsdZ6jR/+sYpJZaqYVKaKSeWkYlKZKk5UTipOKiaVqeKTKk5UpopJZaqYVE4qvqliUpkqJpWpYlKZKiaVb7pYa73GxVrrNS7WWq/xw0Mqd6jcoXKiMlWcqJyo3FExqZxUTBV/SWWqmFSmikllqjhRmSomlaliUplUpoonVKaKf+lirfUaF2ut17hYa72G/eKDVD6pYlKZKk5UpoonVKaKSeWJijtUTiqeUJkqTlROKiaVqWJSmSo+SeWOim+6WGu9xsVa6zUu1lqv8cOHVZyoTBWTyqQyVZyonKhMFXdUTCpTxR0qd6h8kspJxaRyUjGp3KEyVUwqJxVPVJyonFQ8cbHWeo2LtdZrXKy1XuOHh1SmiknliYpJ5Y6Kb6o4UfmkiknlROWkYlI5qbijYlKZKiaVk4pPqphU/qWLtdZrXKy1XuNirfUaP3yYylRxojJVTConFScqU8WkclJxojJVnFRMKicqJxWTylRxojJVnKg8UTGpTBWTylTxhMpJxaQyVUwqn3Sx1nqNi7XWa1ystV7DfvFBKlPFpHJHxaTyTRUnKlPFpDJVfJPKVHGickfFicodFU+onFRMKlPFicpUMalMFZ90sdZ6jYu11mtcrLVe44d/rOJEZaqYVP5SxaTySSonFVPFpDJVTBWTylQxqTxRcYfKN6k8UTGpTBVPXKy1XuNirfUaF2ut17BffJDKScWkMlWcqEwVn6QyVUwqU8WJyknFpDJVfJPKScWkclJxovJExaRyUvFJKlPFJ12stV7jYq31GhdrrdewXzygclLxhModFZPKVHGHylQxqZxUTCpTxaRyUnGiMlVMKlPFpDJVfJPKN1VMKk9UTCpTxRMXa63XuFhrvcbFWus1fnio4kRlqjhRmSqeqDhRmSqmijsqTiomlZOKSeWk4g6VE5WpYlKZKj6pYlKZKk5UTire5GKt9RoXa63XuFhrvcYPH6YyVTyhclJxojJVTBUnKlPFicoTFZPKVHGHylRxojJVfFPFpDKp3KFyUvFJFZ90sdZ6jYu11mtcrLVew37xQSp3VPwllTsqJpWpYlI5qZhUpooTlaliUjmpmFSmiknliYo3UZkqnlCZKp64WGu9xsVa6zUu1lqv8cNDKndU3KHySRUnKicVJxWTyhMqJypPVJxUfJPKVDGpfJPKm1ystV7jYq31Ghdrrdf44aGKb6o4UflLKlPFScWkMlVMKicVd6jcoXJS8YTKicpUMamcVNyhckfFN12stV7jYq31Ghdrrdf44SGVv1QxVUwqT1ScVJyoPFExqZyoTBVPVJyofFLFicpUMamcqEwVn6QyVTxxsdZ6jYu11mtcrLVe44cPq/gklROVqeIOlZOKSWWqeEJlqrij4g6Vk4pJZaqYVKaKE5UnVO6o+KaKT7pYa73GxVrrNS7WWq/xw5ep3FHxhMpJxVQxqUwq31QxqZyoPFHxhMpUMalMFScqJxUnKpPKExUnKlPFJ12stV7jYq31Ghdrrdf44T+mYlKZVO6omFROKr6p4kTlROWkYqp4QmWqmFSmikllqjipOFE5UTmpmFSmiicu1lqvcbHWeo2LtdZr/PAfo/JNFZPKVDGpnFTcoXJSMamcVEwqU8UdFZPKpHKiMlVMKicqd1RMKicq33Sx1nqNi7XWa1ystV7jhy+r+KaKE5WTihOVqWKqmFROKk4q7lCZVE4qTiomlaniRGWqmFSmik+qmFQ+qWJS+aSLtdZrXKy1XuNirfUaP3yYyl9SmSruUDmpOFGZKu5QuaPipOJEZaqYVL6p4pMqJpWp4o6KSWVS+aaLtdZrXKy1XuNirfUa9ou11itcrLVe42Kt9RoXa63XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Ghdrrde4WGu9xsVa6zUu1lqvcbHWeo3/AVgVkRJ6AHoDAAAAAElFTkSuQmCC"
}
```

</details>

<details><summary><code>GET /api/v1/auth/two-factor/pending</code></summary>

Request: `GET /api/v1/auth/two-factor/pending`

Response `200`:

```json
{
  "secret": "OMHSE4BCFMWACOBX",
  "otpauthUrl": "otpauth://totp/EduPlatform:superadmin%40eduplatform.local?secret=OMHSE4BCFMWACOBX&period=30&digits=6&algorithm=SHA1&issuer=EduPlatform",
  "qrCode": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOQAAADkCAYAAACIV4iNAAAAAklEQVR4AewaftIAAAwoSURBVO3BQW7kWhLAQFLw/a/M8TJXDxBU5dZ8ZIT9Yq31Chdrrde4WGu9xsVa6zUu1lqvcbHWeo2LtdZrXKy1XuNirfUaF2ut17hYa73GxVrrNS7WWq9xsdZ6jYu11mtcrLVe44eHVP5SxYnKScWJyhMVk8odFU+ofFLFicoTFZPKVHGiMlVMKn+p4omLtdZrXKy1XuNirfUaP3xYxSepPFExqZxU3KEyqZxUnKicVEwqU8UdKlPFpHJHxaRyonKi8kkVn6TySRdrrde4WGu9xsVa6zV++DKVOyruUPkklanijor/Zyp3VJxUTCpTxR0qn6RyR8U3Xay1XuNirfUaF2ut1/jhP6bijooTlb9UcaIyVUwqT1RMKlPFpDJVnFRMKicVJxX/JRdrrde4WGu9xsVa6zV++I9TmSomlaliqphUpopJZaqYVE4qJpUTlTsqJpVJ5S9VTConFf9lF2ut17hYa73GxVrrNX74soq/pDJV3KFyh8qJylQxqdxRcYfKScUdKicqJxWTyonKVPFJFW9ysdZ6jYu11mtcrLVe44cPU/mXKiaVqeKkYlKZKiaVqWJS+SaVqeIOlaliUpkqJpWpYlK5o2JSOVGZKk5U3uxirfUaF2ut17hYa73GDw9V/D9RmSruUJkqJpWpYlL5pIo7VE5U/lLFpDJVPFHx/+RirfUaF2ut17hYa73GDw+pTBWTyidVTBV3VJyoTBWTyidVTConKp9UMamcqEwVd6icVEwqT6h8UsU3Xay1XuNirfUaF2ut17BffJDKHRWTylRxonJHxaRyR8UdKlPFpDJVPKEyVdyh8kTFHSonFZPKScWkclIxqUwVk8pU8UkXa63XuFhrvcbFWus1fviwikllqjipmFSmipOKSeWOijtUnqiYVO6oOFGZKiaVqeIJlTsqTlTuUDmpmFTuqJhUpoonLtZar3Gx1nqNi7XWa9gvHlB5omJSmSomlaniROWTKj5J5YmKJ1SmihOVk4o7VKaKE5V/qWJSmSqeuFhrvcbFWus1LtZar/HDl1VMKpPKVDGpfFPFpPJJKicVT6hMFXdUTCpTxUnFpDJVTCp3qEwVk8pUMalMFScqU8Wk8k0Xa63XuFhrvcbFWus1fvjHKk4qnqiYVD5JZao4qThRmSqeULmjYlJ5QuWk4qRiUjlR+SSVk4pPulhrvcbFWus1LtZar2G/+EMqU8WJyh0Vk8pUMalMFZ+kclJxh8pJxYnKExV3qJxUTCpTxYnKVHGHylRxonJS8cTFWus1LtZar3Gx1noN+8UXqdxRcaJyUvGEylRxojJVPKEyVTyhMlXcoXJSMancUXGiMlXcofJNFZ90sdZ6jYu11mtcrLVew37xh1SeqJhUnqg4UbmjYlI5qXhC5aRiUpkqJpWTik9SmSpOVE4qJpWTihOVk4pPulhrvcbFWus1LtZar2G/+CCVqWJSuaPiDpU7Ku5QuaPiROWkYlKZKr5J5aRiUpkqJpWp4pNU7qi4Q2Wq+KSLtdZrXKy1XuNirfUa9osHVKaKE5VPqrhD5Zsq/pLKExWTyknFHSpTxaTyRMUdKlPFpDJV/KWLtdZrXKy1XuNirfUa9osvUjmpuENlqrhD5YmKSeWk4pNUpoonVJ6ouENlqphUpoonVO6ouENlqnjiYq31Ghdrrde4WGu9hv3ig1ROKiaVqWJSuaNiUpkq7lD5popJ5ZMqJpWTijtUTipOVKaKE5WTihOVqeJE5Y6KJy7WWq9xsdZ6jYu11mv88MdUpopJZaq4Q+UJlanik1S+qeKkYlKZVO6ouENlqphUpoqTik9SmSomlW+6WGu9xsVa6zUu1lqvYb94QGWquEPlkyo+SWWqeELlTSqeUJkqJpWpYlKZKiaVqWJS+aaKE5Wp4omLtdZrXKy1XuNirfUaPzxUMamcVJxU3KEyqTxRcYfKVDGpTBWTyh0Vd6hMFZPKVDGp3KEyVZxUTCpPVNyhMlWcqHzTxVrrNS7WWq9xsdZ6jR8eUrlD5Q6VqeKk4g6Vk4onKu6omFROVKaKE5WpYlKZKiaVqeJE5V9SmSpOVO6o+KSLtdZrXKy1XuNirfUaPzxUMalMFZPKHRVPqEwVU8UnqdxR8UTFN6mcqEwVU8UdKlPFExVPVEwq33Sx1nqNi7XWa1ystV7jhz9WMalMKt+kMlVMKp9UMak8ofJExR0Vk8qJyh0VJypTxYnKJ6lMFZPKVPHExVrrNS7WWq9xsdZ6jR/+sYpJZaqYVKaKSeWkYlKZKk5UTipOKiaVqeKTKk5UpopJZaqYVE4qvqliUpkqJpWpYlKZKiaVb7pYa73GxVrrNS7WWq/xw0Mqd6jcoXKiMlWcqJyo3FExqZxUTBV/SWWqmFSmikllqjhRmSomlaliUplUpoonVKaKf+lirfUaF2ut17hYa72G/eKDVD6pYlKZKk5UpoonVKaKSeWJijtUTiqeUJkqTlROKiaVqWJSmSo+SeWOim+6WGu9xsVa6zUu1lqv8cOHVZyoTBWTyqQyVZyonKhMFXdUTCpTxR0qd6h8kspJxaRyUjGp3KEyVUwqJxVPVJyonFQ8cbHWeo2LtdZrXKy1XuOHh1SmiknliYpJ5Y6Kb6o4UfmkiknlROWkYlI5qbijYlKZKiaVk4pPqphU/qWLtdZrXKy1XuNirfUaP3yYylRxojJVTConFScqU8WkclJxojJVnFRMKicqJxWTylRxojJVnKg8UTGpTBWTylTxhMpJxaQyVUwqn3Sx1nqNi7XWa1ystV7DfvFBKlPFpHJHxaTyTRUnKlPFpDJVfJPKVHGickfFicodFU+onFRMKlPFicpUMalMFZ90sdZ6jYu11mtcrLVe44d/rOJEZaqYVP5SxaTySSonFVPFpDJVTBWTylQxqTxRcYfKN6k8UTGpTBVPXKy1XuNirfUaF2ut17BffJDKScWkMlWcqEwVn6QyVUwqU8WJyknFpDJVfJPKScWkclJxovJExaRyUvFJKlPFJ12stV7jYq31GhdrrdewXzygclLxhModFZPKVHGHylQxqZxUTCpTxaRyUnGiMlVMKlPFpDJVfJPKN1VMKk9UTCpTxRMXa63XuFhrvcbFWus1fnio4kRlqjhRmSqeqDhRmSqmijsqTiomlZOKSeWk4g6VE5WpYlKZKj6pYlKZKk5UTire5GKt9RoXa63XuFhrvcYPH6YyVTyhclJxojJVTBUnKlPFicoTFZPKVHGHylRxojJVfFPFpDKp3KFyUvFJFZ90sdZ6jYu11mtcrLVew37xQSp3VPwllTsqJpWpYlI5qZhUpooTlaliUjmpmFSmiknliYo3UZkqnlCZKp64WGu9xsVa6zUu1lqv8cNDKndU3KHySRUnKicVJxWTyhMqJypPVJxUfJPKVDGpfJPKm1ystV7jYq31Ghdrrdf44aGKb6o4UflLKlPFScWkMlVMKicVd6jcoXJS8YTKicpUMamcVNyhckfFN12stV7jYq31Ghdrrdf44SGVv1QxVUwqT1ScVJyoPFExqZyoTBVPVJyofFLFicpUMamcqEwVn6QyVTxxsdZ6jYu11mtcrLVe44cPq/gklROVqeIOlZOKSWWqeEJlqrij4g6Vk4pJZaqYVKaKE5UnVO6o+KaKT7pYa73GxVrrNS7WWq/xw5ep3FHxhMpJxVQxqUwq31QxqZyoPFHxhMpUMalMFScqJxUnKpPKExUnKlPFJ12stV7jYq31Ghdrrdf44T+mYlKZVO6omFROKr6p4kTlROWkYqp4QmWqmFSmikllqjipOFE5UTmpmFSmiicu1lqvcbHWeo2LtdZr/PAfo/JNFZPKVDGpnFTcoXJSMamcVEwqU8UdFZPKpHKiMlVMKicqd1RMKicq33Sx1nqNi7XWa1ystV7jhy+r+KaKE5WTihOVqWKqmFROKk4q7lCZVE4qTiomlaniRGWqmFSmik+qmFQ+qWJS+aSLtdZrXKy1XuNirfUaP3yYyl9SmSruUDmpOFGZKu5QuaPipOJEZaqYVL6p4pMqJpWp4o6KSWVS+aaLtdZrXKy1XuNirfUa9ou11itcrLVe42Kt9RoXa63XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Ghdrrde4WGu9xsVa6zUu1lqvcbHWeo3/AVgVkRJ6AHoDAAAAAElFTkSuQmCC"
}
```

</details>

<details><summary><code>POST /api/v1/auth/two-factor/enable</code></summary>

Request: `POST /api/v1/auth/two-factor/enable`

```json
{
  "code": "079813"
}
```

Response `200`:

```json
{
  "twoFactor": "on"
}
```

</details>

<details><summary><code>POST /api/v1/auth/two-factor/disable</code></summary>

Request: `POST /api/v1/auth/two-factor/disable`

```json
{
  "password": "ChangeMe@12345-New1",
  "code": "442567"
}
```

Response `200`:

```json
{
  "twoFactor": "off"
}
```

</details>

## 3. Build the academic year

**Organization admin.** Create and activate a year, choose what is taught for the type of organization, add sections at each branch, then subjects, chapters and holidays. The steps show an Intermediate college; schools choose classes and degree colleges add courses instead (under More).

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/academic-years` | Create an academic year | Permission `academic.year.create` |
| 2 | `POST` | `/api/v1/academic-years/{id}/activate` | Make a year the current one | Permission `academic.year.update` |
| 3 | `PUT` | `/api/v1/academic-structure/groups` | Intermediate: choose the groups (MPC, BiPC …) | Permission `academic.structure.update` |
| 4 | `POST` | `/api/v1/academic-structure/streams` | Intermediate: add a stream to a group | Permission `academic.structure.create` |
| 5 | `GET` | `/api/v1/academic-structure` | The organization's structure (levels and classes) | Permission `academic.structure.view` |
| 6 | `POST` | `/api/v1/branches/{id}/sections` | Add a section at a branch | Permission `academic.structure.create` |
| 7 | `POST` | `/api/v1/subjects` | Create a subject | Permission `academic.subject.create` |
| 8 | `PUT` | `/api/v1/classes/{id}/subjects` | Set the subjects of a class or section | Permission `academic.structure.update` |
| 9 | `POST` | `/api/v1/subjects/{id}/chapters` | Add chapters to a subject | Permission `academic.subject.update` |
| 10 | `PUT` | `/api/v1/calendar/weekly-off` | Set the weekly off days | Permission `academic.calendar.update` |
| 11 | `POST` | `/api/v1/holidays` | Add a holiday | Permission `academic.calendar.create` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `PUT` | `/api/v1/academic-structure/school-classes` | School: choose the classes taught | Permission `academic.structure.update` |
| `POST` | `/api/v1/academic-structure/courses` | Degree / Engineering: add a course | Permission `academic.structure.create` |
| `POST` | `/api/v1/academic-structure/courses/{id}/specializations` | Degree / Engineering: add a specialization | Permission `academic.structure.create` |
| `PATCH` | `/api/v1/academic-structure/programmes/{id}` | Edit a course or specialization | Permission `academic.structure.update` |
| `DELETE` | `/api/v1/academic-structure/programmes/{id}` | Delete a course or specialization | Permission `academic.structure.delete` |
| `PATCH` | `/api/v1/academic-structure/streams/{group}/{code}` | Intermediate: rename a stream | Permission `academic.structure.update` |
| `DELETE` | `/api/v1/academic-structure/streams/{group}/{code}` | Intermediate: delete a stream | Permission `academic.structure.delete` |
| `PUT` | `/api/v1/academic-structure/level-names` | Rename the levels (e.g. Year, Group, Stream) | Permission `academic.structure.update` |
| `PUT` | `/api/v1/branches/{id}/groups` | Intermediate: the groups a branch runs | Permission `academic.structure.update` |
| `GET` | `/api/v1/academic-years` | List academic years | Permission `academic.year.view` |
| `PATCH` | `/api/v1/academic-years/{id}` | Rename or change the dates of a year | Permission `academic.year.update` |
| `DELETE` | `/api/v1/academic-years/{id}` | Delete an unused year | Permission `academic.year.delete` |
| `GET` | `/api/v1/branches/{id}/sections` | List a branch's sections | Permission `academic.structure.view` |
| `PATCH` | `/api/v1/classes/{id}` | Edit a class or section | Permission `academic.structure.update` |
| `DELETE` | `/api/v1/classes/{id}` | Delete a class or section | Permission `academic.structure.delete` |
| `GET` | `/api/v1/subjects` | List subjects | Permission `academic.subject.view` |
| `PATCH` | `/api/v1/subjects/{id}` | Edit a subject | Permission `academic.subject.update` |
| `DELETE` | `/api/v1/subjects/{id}` | Delete a subject | Permission `academic.subject.delete` |
| `GET` | `/api/v1/classes/{id}/subjects` | Subjects taught in a class or section | Permission `academic.structure.view` |
| `GET` | `/api/v1/subjects/{id}/chapters` | List a subject's chapters (syllabus) | Permission `academic.subject.view` |
| `PUT` | `/api/v1/subjects/{id}/chapters/order` | Reorder a subject's chapters | Permission `academic.subject.update` |
| `PATCH` | `/api/v1/chapters/{id}` | Edit a chapter | Permission `academic.subject.update` |
| `DELETE` | `/api/v1/chapters/{id}` | Delete a chapter | Permission `academic.subject.update` |
| `GET` | `/api/v1/calendar` | Calendar: weekly off days and holidays | Permission `academic.calendar.view` |
| `DELETE` | `/api/v1/holidays/{id}` | Delete a holiday | Permission `academic.calendar.delete` |

<details><summary><code>POST /api/v1/academic-years</code></summary>

Request: `POST /api/v1/academic-years`

```json
{
  "name": "2026-27",
  "startsOn": "2026-06-01",
  "endsOn": "2027-03-31"
}
```

Response `201`:

```json
{
  "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "2026-27",
  "startsOn": "2026-06-01T00:00:00.000Z",
  "endsOn": "2027-03-31T00:00:00.000Z",
  "status": "PLANNED",
  "createdAt": "2026-12-24T07:57:51.660Z",
  "updatedAt": "2026-12-24T07:57:51.660Z"
}
```

</details>

<details><summary><code>POST /api/v1/academic-years/{id}/activate</code></summary>

Request: `POST /api/v1/academic-years/01a2a70e-72ac-7ec1-8eac-dd29e17c1802/activate`

Response `200`:

```json
{
  "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "2026-27",
  "startsOn": "2026-06-01T00:00:00.000Z",
  "endsOn": "2027-03-31T00:00:00.000Z",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:57:51.660Z",
  "updatedAt": "2026-12-24T07:57:51.666Z"
}
```

</details>

<details><summary><code>PUT /api/v1/academic-structure/groups</code></summary>

Request: `PUT /api/v1/academic-structure/groups`

```json
{
  "codes": [
    "MPC",
    "BIPC",
    "CEC"
  ]
}
```

Response `200`:

```json
[
  "MPC",
  "BIPC",
  "CEC"
]
```

</details>

<details><summary><code>POST /api/v1/academic-structure/streams</code></summary>

Request: `POST /api/v1/academic-structure/streams`

```json
{
  "groupCode": "MPC",
  "name": "IIT-JEE Coaching",
  "code": "IIT"
}
```

Response `201`:

```json
[
  {
    "id": "01a2a70e-7317-75b1-b3e1-0c041ba0d362",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": null,
    "parentId": "01a2a70e-72f6-7382-b760-3e1b68397610",
    "level": 3,
    "name": "IIT-JEE Coaching",
    "code": "IIT",
    "sortOrder": 1,
    "isActive": true,
    "builtIn": false,
    "longTerm": false,
    "placeholder": false,
    "nextClassId": null,
    "createdAt": "2026-12-24T07:57:51.767Z",
    "updatedAt": "2026-12-24T07:57:51.767Z"
  },
  {
    "id": "01a2a70e-7319-79b2-9836-55982a66a994",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": null,
    "parentId": "01a2a70e-72fa-7550-abde-91c981a601f6",
    "level": 3,
    "name": "IIT-JEE Coaching",
    "code": "IIT",
    "sortOrder": 1,
    "isActive": true,
    "builtIn": false,
    "longTerm": false,
    "placeholder": false,
    "nextClassId": null,
    "createdAt": "2026-12-24T07:57:51.769Z",
    "updatedAt": "2026-12-24T07:57:51.769Z"
  }
]
```

</details>

<details><summary><code>GET /api/v1/academic-structure</code></summary>

Request: `GET /api/v1/academic-structure`

Response `200`:

```json
{
  "type": "INTERMEDIATE",
  "levels": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ],
  "yearLevel": 1,
  "sectionLevel": 4,
  "classes": [
    {
      "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "branchId": null,
      "parentId": null,
      "level": 1,
      "name": "Junior (1st Year)",
      "code": "JR",
      "sortOrder": 1,
      "isActive": true,
      "builtIn": true,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": "01a2a70e-66d4-7e31-9629-829559c4fe51",
      "createdAt": "2026-12-24T07:57:48.626Z",
      "updatedAt": "2026-12-24T07:57:48.631Z"
    },
    {
      "id": "01a2a70e-66d4-7e31-9629-829559c4fe51",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "branchId": null,
      "parentId": null,
      "level": 1,
      "name": "Senior (2nd Year)",
      "code": "SR",
      "sortOrder": 2,
      "isActive": true,
      "builtIn": true,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-24T07:57:48.628Z",
      "updatedAt": "2026-12-24T07:57:48.628Z"
    },
    {
      "id": "01a2a70e-66d5-7da2-9dfb-2263a391b734",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "branchId": null,
      "parentId": null,
      "level": 1,
      "name": "Long Term",
      "code": "LT",
      "sortOrder": 3,
      "isActive": true,
      "builtIn": true,
      "longTerm": true,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-24T07:57:48.630Z",
      "updatedAt": "2026-12-24T07:57:48.630Z"
    }
  ],
  "builtIn": [
    {
      "code": "MPC",
      "name": "MPC",
      "enabled": true
    },
    {
      "code": "BIPC",
      "name": "BiPC",
      "enabled": true
    },
    {
      "code": "CEC",
      "name": "CEC",
      "enabled": true
    }
  ],
  "branchGroups": {
    "01a2a70e-66dc-7f33-9a09-becc7764fe6f": [
      "MPC",
      "BIPC",
      "CEC"
    ],
    "01a2a70e-66e4-7540-9d43-820028298b74": [
      "MPC",
      "BIPC"
    ]
  },
  "sectionCounts": {
    "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4": 4,
    "01a2a70e-66d4-7e31-9629-829559c4fe51": 1,
    "01a2a70e-66d5-7da2-9dfb-2263a391b734": 0,
    "01a2a70e-72f6-7382-b760-3e1b68397610": 3,
    "01a2a70e-72fa-7550-abde-91c981a601f6": 1,
    "01a2a70e-72fd-7170-84ea-554e999cf620": 1,
    "01a2a70e-7300-71b2-a7be-90f5358f29bd": 0,
    "01a2a70e-7303-7d83-8a57-a514095cba74": 0,
    "01a2a70e-7306-7393-80ac-e5e61babddf2": 0,
    "01a2a70e-72f8-72a3-b53c-5a928bf95580": 2,
    "01a2a70e-72fb-77a0-a6ea-ddd051f11a2c": 1,
    "01a2a70e-72ff-7680-b4c5-00eb45b1839f": 1,
    "01a2a70e-7302-7962-a603-fbda365caaa9": 0,
    "01a2a70e-7305-7cc3-a454-f151ed2ae85d": 0,
    "01a2a70e-7307-7ff2-836b-002b7372cdc2": 0,
    "01a2a70e-7317-75b1-b3e1-0c041ba0d362": 1,
    "01a2a70e-7319-79b2-9836-55982a66a994": 0
  }
}
```

</details>

<details><summary><code>POST /api/v1/branches/{id}/sections</code></summary>

Request: `POST /api/v1/branches/01a2a70e-66dc-7f33-9a09-becc7764fe6f/sections`

```json
{
  "parentId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
  "name": "A",
  "code": "A"
}
```

Response `201`:

```json
{
  "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "parentId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
  "level": 4,
  "name": "A",
  "code": "A",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T07:57:51.851Z",
  "updatedAt": "2026-12-24T07:57:51.851Z"
}
```

</details>

<details><summary><code>POST /api/v1/subjects</code></summary>

Request: `POST /api/v1/subjects`

```json
{
  "name": "Mathematics IA",
  "code": "MATH1A"
}
```

Response `201`:

```json
{
  "id": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Mathematics IA",
  "code": "MATH1A",
  "isActive": true,
  "createdAt": "2026-12-24T07:57:51.979Z",
  "updatedAt": "2026-12-24T07:57:51.979Z"
}
```

Request: `POST /api/v1/subjects`

```json
{
  "name": ""
}
```

Response `400`:

```json
{
  "message": [
    "name must be longer than or equal to 2 characters",
    "code must be longer than or equal to 1 characters",
    "code may only contain letters, digits, _ and -"
  ],
  "error": "Bad Request",
  "statusCode": 400
}
```

</details>

<details><summary><code>PUT /api/v1/classes/{id}/subjects</code></summary>

Request: `PUT /api/v1/classes/01a2a70e-72f8-72a3-b53c-5a928bf95580/subjects`

```json
{
  "subjectIds": [
    "01a2a70e-73ea-7430-b478-0c4205bab8a8",
    "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
    "01a2a70e-73f9-7070-bebc-f50d75568bc8",
    "01a2a70e-73fe-72e2-b418-7b57909a12af"
  ]
}
```

Response `200`:

```json
[
  {
    "id": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Mathematics IA",
    "code": "MATH1A",
    "isActive": true,
    "createdAt": "2026-12-24T07:57:51.979Z",
    "updatedAt": "2026-12-24T07:57:51.979Z"
  },
  {
    "id": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Physics",
    "code": "PHY",
    "isActive": true,
    "createdAt": "2026-12-24T07:57:51.986Z",
    "updatedAt": "2026-12-24T07:57:51.986Z"
  },
  {
    "id": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Chemistry",
    "code": "CHE",
    "isActive": true,
    "createdAt": "2026-12-24T07:57:51.993Z",
    "updatedAt": "2026-12-24T07:57:51.993Z"
  }
]
```

</details>

<details><summary><code>POST /api/v1/subjects/{id}/chapters</code></summary>

Request: `POST /api/v1/subjects/01a2a70e-73ea-7430-b478-0c4205bab8a8/chapters`

```json
{
  "names": [
    "Functions",
    "Mathematical Induction",
    "Matrices",
    "Addition of Vectors"
  ]
}
```

Response `201`:

```json
{
  "added": 4
}
```

</details>

<details><summary><code>PUT /api/v1/calendar/weekly-off</code></summary>

Request: `PUT /api/v1/calendar/weekly-off`

```json
{
  "days": [
    0
  ]
}
```

Response `200`:

```json
{
  "weeklyOffDays": [
    0
  ]
}
```

</details>

<details><summary><code>POST /api/v1/holidays</code></summary>

Request: `POST /api/v1/holidays`

```json
{
  "name": "Sankranti",
  "startsOn": "2027-01-13",
  "endsOn": "2027-01-16"
}
```

Response `201`:

```json
{
  "id": "01a2a70e-746c-7370-9d5e-f249c80d859a",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": null,
  "name": "Sankranti",
  "startsOn": "2027-01-13T00:00:00.000Z",
  "endsOn": "2027-01-16T00:00:00.000Z",
  "createdAt": "2026-12-24T07:57:52.108Z",
  "updatedAt": "2026-12-24T07:57:52.108Z"
}
```

</details>

<details><summary><code>PUT /api/v1/academic-structure/school-classes</code></summary>

Request: `PUT /api/v1/academic-structure/school-classes`

```json
{
  "codes": [
    "LKG",
    "UKG",
    "C1",
    "C2",
    "C3"
  ]
}
```

Response `200`:

```json
[
  "LKG",
  "UKG",
  "C1",
  "C2",
  "C3"
]
```

</details>

<details><summary><code>POST /api/v1/academic-structure/courses</code></summary>

Request: `POST /api/v1/academic-structure/courses`

```json
{
  "name": "B.Com",
  "code": "BCOM",
  "years": 3
}
```

Response `201`:

```json
{
  "id": "01a2a70e-70aa-7673-b78f-3348e312ab5f",
  "organizationId": "01a2a70e-68d4-7bd3-b116-e8dbb227f9b7",
  "branchId": null,
  "parentId": null,
  "level": 1,
  "name": "B.Com",
  "code": "BCOM",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T07:57:51.146Z",
  "updatedAt": "2026-12-24T07:57:51.146Z"
}
```

</details>

<details><summary><code>POST /api/v1/academic-structure/courses/{id}/specializations</code></summary>

Request: `POST /api/v1/academic-structure/courses/01a2a70e-70c1-7683-a29f-7d76f97d9ff9/specializations`

```json
{
  "name": "Maths, Physics, Computers",
  "code": "MPCS",
  "years": 3
}
```

Response `201`:

```json
{
  "id": "01a2a70e-70d1-72b0-b931-bf6d412a91c1",
  "organizationId": "01a2a70e-68d4-7bd3-b116-e8dbb227f9b7",
  "branchId": null,
  "parentId": "01a2a70e-70c1-7683-a29f-7d76f97d9ff9",
  "level": 2,
  "name": "Maths, Physics, Computers",
  "code": "MPCS",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T07:57:51.185Z",
  "updatedAt": "2026-12-24T07:57:51.185Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/academic-structure/programmes/{id}</code></summary>

Request: `PATCH /api/v1/academic-structure/programmes/01a2a70e-70d1-72b0-b931-bf6d412a91c1`

```json
{
  "name": "Maths, Physics, Computer Science"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-70d1-72b0-b931-bf6d412a91c1",
  "organizationId": "01a2a70e-68d4-7bd3-b116-e8dbb227f9b7",
  "branchId": null,
  "parentId": "01a2a70e-70c1-7683-a29f-7d76f97d9ff9",
  "level": 2,
  "name": "Maths, Physics, Computer Science",
  "code": "MPCS",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T07:57:51.185Z",
  "updatedAt": "2026-12-24T07:57:51.207Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/academic-structure/programmes/{id}</code></summary>

Request: `DELETE /api/v1/academic-structure/programmes/01a2a70e-70aa-7673-b78f-3348e312ab5f`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>PATCH /api/v1/academic-structure/streams/{group}/{code}</code></summary>

Request: `PATCH /api/v1/academic-structure/streams/MPC/IIT`

```json
{
  "name": "IIT-JEE Integrated"
}
```

Response `200`:

```json
{
  "renamed": 2
}
```

</details>

<details><summary><code>DELETE /api/v1/academic-structure/streams/{group}/{code}</code></summary>

Request: `DELETE /api/v1/academic-structure/streams/BIPC/NLT`

Response `200`:

```json
{
  "deleted": 1
}
```

</details>

<details><summary><code>PUT /api/v1/academic-structure/level-names</code></summary>

Request: `PUT /api/v1/academic-structure/level-names`

```json
{
  "names": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ]
}
```

Response `200`:

```json
{
  "levels": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ]
}
```

</details>

<details><summary><code>PUT /api/v1/branches/{id}/groups</code></summary>

Request: `PUT /api/v1/branches/01a2a70e-66e4-7540-9d43-820028298b74/groups`

```json
{
  "codes": [
    "MPC",
    "BIPC"
  ]
}
```

Response `200`:

```json
{
  "branchId": "01a2a70e-66e4-7540-9d43-820028298b74",
  "groups": [
    "MPC",
    "BIPC"
  ]
}
```

</details>

<details><summary><code>GET /api/v1/academic-years</code></summary>

Request: `GET /api/v1/academic-years`

Response `200`:

```json
[
  {
    "id": "01a2a70e-72b8-7b13-8bdd-af498f4efeea",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "2027-28 (planned)",
    "startsOn": "2027-06-01T00:00:00.000Z",
    "endsOn": "2028-03-31T00:00:00.000Z",
    "status": "PLANNED",
    "createdAt": "2026-12-24T07:57:51.673Z",
    "updatedAt": "2026-12-24T07:57:51.682Z"
  },
  {
    "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "2026-27",
    "startsOn": "2026-06-01T00:00:00.000Z",
    "endsOn": "2027-03-31T00:00:00.000Z",
    "status": "ACTIVE",
    "createdAt": "2026-12-24T07:57:51.660Z",
    "updatedAt": "2026-12-24T07:57:51.666Z"
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/academic-years/{id}</code></summary>

Request: `PATCH /api/v1/academic-years/01a2a70e-72b8-7b13-8bdd-af498f4efeea`

```json
{
  "name": "2027-28 (planned)"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-72b8-7b13-8bdd-af498f4efeea",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "2027-28 (planned)",
  "startsOn": "2027-06-01T00:00:00.000Z",
  "endsOn": "2028-03-31T00:00:00.000Z",
  "status": "PLANNED",
  "createdAt": "2026-12-24T07:57:51.673Z",
  "updatedAt": "2026-12-24T07:57:51.682Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/academic-years/{id}</code></summary>

Request: `DELETE /api/v1/academic-years/01a2a70e-72c8-7533-b040-b45e3d73a414`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/branches/{id}/sections</code></summary>

Request: `GET /api/v1/branches/01a2a70e-66dc-7f33-9a09-becc7764fe6f/sections`

Response `200`:

```json
{
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "sections": [
    {
      "id": "01a2a70e-738b-7631-8108-c74410c4487f",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "parentId": "01a2a70e-7317-75b1-b3e1-0c041ba0d362",
      "level": 4,
      "name": "IIT-1",
      "code": "I1",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-24T07:57:51.883Z",
      "updatedAt": "2026-12-24T07:57:51.883Z",
      "path": "Junior (1st Year) › MPC › IIT-JEE Integrated"
    },
    {
      "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "parentId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
      "level": 4,
      "name": "A",
      "code": "A",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-24T07:57:51.851Z",
      "updatedAt": "2026-12-24T07:57:51.851Z",
      "path": "Junior (1st Year) › MPC › Regular (IPE)"
    },
    {
      "id": "01a2a70e-737a-7e10-afb9-492dda031cc4",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "parentId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
      "level": 4,
      "name": "B",
      "code": "B",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-24T07:57:51.867Z",
      "updatedAt": "2026-12-24T07:57:51.867Z",
      "path": "Junior (1st Year) › MPC › Regular (IPE)"
    }
  ]
}
```

</details>

<details><summary><code>PATCH /api/v1/classes/{id}</code></summary>

Request: `PATCH /api/v1/classes/01a2a70e-737a-7e10-afb9-492dda031cc4`

```json
{
  "name": "B (English medium)"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-737a-7e10-afb9-492dda031cc4",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "parentId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
  "level": 4,
  "name": "B (English medium)",
  "code": "B",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T07:57:51.867Z",
  "updatedAt": "2026-12-24T07:57:51.948Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/classes/{id}</code></summary>

Request: `DELETE /api/v1/classes/01a2a70e-73bc-7f81-a4f1-7ebe4f7bb7f7`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/subjects</code></summary>

Request: `GET /api/v1/subjects`

Response `200`:

```json
[
  {
    "id": "01a2a70e-7403-7ee2-bfd3-24a3764b3cbc",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Botany",
    "code": "BOT",
    "isActive": true,
    "createdAt": "2026-12-24T07:57:52.003Z",
    "updatedAt": "2026-12-24T07:57:52.003Z",
    "_count": {
      "classes": 0
    }
  },
  {
    "id": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Chemistry",
    "code": "CHE",
    "isActive": true,
    "createdAt": "2026-12-24T07:57:51.993Z",
    "updatedAt": "2026-12-24T07:57:51.993Z",
    "_count": {
      "classes": 0
    }
  },
  {
    "id": "01a2a70e-73fe-72e2-b418-7b57909a12af",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "English (Paper I)",
    "code": "ENG",
    "isActive": true,
    "createdAt": "2026-12-24T07:57:51.998Z",
    "updatedAt": "2026-12-24T07:57:52.014Z",
    "_count": {
      "classes": 0
    }
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/subjects/{id}</code></summary>

Request: `PATCH /api/v1/subjects/01a2a70e-73fe-72e2-b418-7b57909a12af`

```json
{
  "name": "English (Paper I)"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-73fe-72e2-b418-7b57909a12af",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "English (Paper I)",
  "code": "ENG",
  "isActive": true,
  "createdAt": "2026-12-24T07:57:51.998Z",
  "updatedAt": "2026-12-24T07:57:52.014Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/subjects/{id}</code></summary>

Request: `DELETE /api/v1/subjects/01a2a70e-7408-7143-84d4-03b004ca4c2a`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/classes/{id}/subjects</code></summary>

Request: `GET /api/v1/classes/01a2a70e-736a-7fa2-9cb1-ef0c564ad105/subjects`

Response `200`:

```json
{
  "class": {
    "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
    "name": "A",
    "code": "A",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
  },
  "path": [
    {
      "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
      "name": "Junior (1st Year)"
    },
    {
      "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
      "name": "MPC"
    },
    {
      "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
      "name": "Regular (IPE)"
    }
  ],
  "own": [],
  "inherited": [
    {
      "subject": {
        "id": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "name": "Mathematics IA",
        "code": "MATH1A",
        "isActive": true,
        "createdAt": "2026-12-24T07:57:51.979Z",
        "updatedAt": "2026-12-24T07:57:51.979Z"
      },
      "from": {
        "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
        "name": "Regular (IPE)"
      }
    },
    {
      "subject": {
        "id": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "name": "Physics",
        "code": "PHY",
        "isActive": true,
        "createdAt": "2026-12-24T07:57:51.986Z",
        "updatedAt": "2026-12-24T07:57:51.986Z"
      },
      "from": {
        "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
        "name": "Regular (IPE)"
      }
    },
    {
      "subject": {
        "id": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "name": "Chemistry",
        "code": "CHE",
        "isActive": true,
        "createdAt": "2026-12-24T07:57:51.993Z",
        "updatedAt": "2026-12-24T07:57:51.993Z"
      },
      "from": {
        "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
        "name": "Regular (IPE)"
      }
    }
  ],
  "available": [
    {
      "id": "01a2a70e-7403-7ee2-bfd3-24a3764b3cbc",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "name": "Botany",
      "code": "BOT",
      "isActive": true,
      "createdAt": "2026-12-24T07:57:52.003Z",
      "updatedAt": "2026-12-24T07:57:52.003Z"
    },
    {
      "id": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "name": "Chemistry",
      "code": "CHE",
      "isActive": true,
      "createdAt": "2026-12-24T07:57:51.993Z",
      "updatedAt": "2026-12-24T07:57:51.993Z"
    },
    {
      "id": "01a2a70e-73fe-72e2-b418-7b57909a12af",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "name": "English (Paper I)",
      "code": "ENG",
      "isActive": true,
      "createdAt": "2026-12-24T07:57:51.998Z",
      "updatedAt": "2026-12-24T07:57:52.014Z"
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/subjects/{id}/chapters</code></summary>

Request: `GET /api/v1/subjects/01a2a70e-73ea-7430-b478-0c4205bab8a8/chapters`

Response `200`:

```json
{
  "subject": {
    "id": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
    "code": "MATH1A",
    "name": "Mathematics IA"
  },
  "chapters": [
    {
      "id": "01a2a70e-7422-7242-8f68-38433e8a76ef",
      "name": "Functions",
      "sortOrder": 0,
      "isActive": true
    },
    {
      "id": "01a2a70e-7422-7242-8f68-3852268f760b",
      "name": "Mathematical Induction",
      "sortOrder": 1,
      "isActive": true
    },
    {
      "id": "01a2a70e-7422-7242-8f68-386874343879",
      "name": "Matrices",
      "sortOrder": 2,
      "isActive": true
    }
  ]
}
```

</details>

<details><summary><code>PUT /api/v1/subjects/{id}/chapters/order</code></summary>

Request: `PUT /api/v1/subjects/01a2a70e-73ea-7430-b478-0c4205bab8a8/chapters/order`

```json
{
  "chapterIds": [
    "01a2a70e-7422-7242-8f68-387124645ce6",
    "01a2a70e-7422-7242-8f68-386874343879",
    "01a2a70e-7422-7242-8f68-3852268f760b",
    "01a2a70e-7422-7242-8f68-38433e8a76ef"
  ]
}
```

Response `200`:

```json
{
  "reordered": 4
}
```

</details>

<details><summary><code>PATCH /api/v1/chapters/{id}</code></summary>

Request: `PATCH /api/v1/chapters/01a2a70e-7422-7242-8f68-38433e8a76ef`

```json
{
  "name": "Functions and Relations"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-7422-7242-8f68-38433e8a76ef",
  "name": "Functions and Relations",
  "sortOrder": 3,
  "isActive": true
}
```

</details>

<details><summary><code>DELETE /api/v1/chapters/{id}</code></summary>

Request: `DELETE /api/v1/chapters/01a2a70e-7422-7242-8f68-387124645ce6`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/calendar</code></summary>

Request: `GET /api/v1/calendar?from=2027-01-01&to=2027-01-31`

Response `200`:

```json
{
  "weeklyOffDays": [
    0
  ],
  "holidays": [
    {
      "id": "01a2a70e-746c-7370-9d5e-f249c80d859a",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "branchId": null,
      "name": "Sankranti",
      "startsOn": "2027-01-13T00:00:00.000Z",
      "endsOn": "2027-01-16T00:00:00.000Z",
      "createdAt": "2026-12-24T07:57:52.108Z",
      "updatedAt": "2026-12-24T07:57:52.108Z",
      "branch": null
    }
  ]
}
```

</details>

<details><summary><code>DELETE /api/v1/holidays/{id}</code></summary>

Request: `DELETE /api/v1/holidays/01a2a70e-7474-7a22-8bf8-c97a02fd6d7e`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

## 4. Add staff and roles

**Organization admin.** Give each person a login and one or more roles, each for the whole organization or one branch. Nobody can hand out more than they have.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `GET` | `/api/v1/branches` | List branches | Permission `platform.branch.view` |
| 2 | `GET` | `/api/v1/roles` | List roles | Permission `access.role.view` |
| 3 | `POST` | `/api/v1/users` | Create a user | Permission `access.user.create` |
| 4 | `POST` | `/api/v1/users/{id}/roles` | Give a user a role (at a branch) | Permission `access.user.update` |
| 5 | `GET` | `/api/v1/users` | List users | Permission `access.user.view` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/users/{id}` | Get a user | Permission `access.user.view` |
| `PATCH` | `/api/v1/users/{id}` | Rename a user | Permission `access.user.update` |
| `DELETE` | `/api/v1/users/{id}/roles/{assignmentId}` | Take a role away from a user | Permission `access.user.update` |
| `POST` | `/api/v1/users/{id}/deactivate` | Deactivate a user | Permission `access.user.update` |
| `POST` | `/api/v1/users/{id}/activate` | Activate a user | Permission `access.user.update` |
| `POST` | `/api/v1/users/{id}/reset-password` | Reset a user's password (temporary password shown once) | Permission `access.user.update` |
| `GET` | `/api/v1/permissions` | Permissions the organization can use | Permission `access.role.view` |
| `POST` | `/api/v1/roles` | Create a role | Permission `access.role.create` |
| `GET` | `/api/v1/roles/{id}` | Get a role | Permission `access.role.view` |
| `PATCH` | `/api/v1/roles/{id}` | Edit a role | Permission `access.role.update` |
| `POST` | `/api/v1/roles/{id}/reset` | Reset a customized predefined role | Permission `access.role.update` |
| `DELETE` | `/api/v1/roles/{id}` | Delete a role | Permission `access.role.delete` |
| `GET` | `/api/v1/organization` | Your organization's details | Permission `platform.organization.view` |
| `PATCH` | `/api/v1/organization` | Change your organization's contact details | Permission `platform.organization.update` |
| `GET` | `/api/v1/organization/settings` | Settings every screen needs (any staff user) | Any staff user of the organization |
| `GET` | `/api/v1/branches/{id}` | Get a branch | Permission `platform.branch.view` |
| `PATCH` | `/api/v1/branches/{id}` | Rename a branch | Permission `platform.branch.update` |
| `GET` | `/api/v1/audit-logs` | The organization's audit log | Permission `audit.log.view` |

<details><summary><code>GET /api/v1/branches</code></summary>

Request: `GET /api/v1/branches`

Response `200`:

```json
[
  {
    "id": "01a2a70e-66e4-7540-9d43-820028298b74",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Ameerpet Campus",
    "code": "AMP",
    "status": "ACTIVE",
    "createdAt": "2026-12-24T07:57:48.644Z",
    "updatedAt": "2026-12-24T07:57:48.644Z",
    "students": 0
  },
  {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "KPHB Campus",
    "code": "KPHB",
    "status": "ACTIVE",
    "createdAt": "2026-12-24T07:57:48.637Z",
    "updatedAt": "2026-12-24T07:57:48.637Z",
    "students": 0
  }
]
```

</details>

<details><summary><code>GET /api/v1/roles</code></summary>

Request: `GET /api/v1/roles`

Response `200`:

```json
[
  {
    "id": "01a2a70e-665f-7732-9700-7b08c96540b6",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Organization admin",
    "description": "Full access to everything in the organization",
    "permissions": [
      "platform.organization.view",
      "platform.organization.update",
      "platform.branch.view",
      "platform.branch.update",
      "access.user.view",
      "access.user.create",
      "access.user.update",
      "access.role.view",
      "access.role.create",
      "access.role.update",
      "access.role.delete",
      "audit.log.view",
      "academic.year.view",
      "academic.year.create",
      "academic.year.update",
      "academic.year.delete",
      "academic.structure.view",
      "academic.structure.create",
      "academic.structure.update",
      "academic.structure.delete",
      "academic.subject.view",
      "academic.subject.create",
      "academic.subject.update",
      "academic.subject.delete",
      "academic.calendar.view",
      "academic.calendar.create",
      "academic.calendar.update",
      "academic.calendar.delete",
      "students.student.view",
      "students.student.create",
      "students.student.update",
      "students.student.delete",
      "students.student.import",
      "students.student.export",
      "students.sensitive.view",
      "students.enrolment.promote",
      "students.enrolment.transfer",
      "students.document.view",
      "students.document.create",
      "students.document.update",
      "students.document.delete",
      "students.settings.view",
      "students.settings.update",
      "attendance.record.view",
      "attendance.record.mark",
      "attendance.record.correct",
      "attendance.record.unlock",
      "attendance.record.import",
      "attendance.staff.view",
      "attendance.staff.mark",
      "attendance.staff.self",
      "attendance.leave.view",
      "attendance.leave.request",
      "attendance.leave.approve",
      "attendance.calendar.view",
      "attendance.calendar.update",
      "attendance.alert.view",
      "attendance.alert.update",
      "attendance.policy.view",
      "attendance.policy.update",
      "attendance.device.view",
      "attendance.device.create",
      "attendance.device.update",
      "attendance.device.delete",
      "attendance.report.view",
      "attendance.report.export",
      "evaluation.settings.view",
      "evaluation.settings.update",
      "evaluation.exam.view",
      "evaluation.exam.create",
      "evaluation.exam.update",
      "evaluation.exam.delete",
      "evaluation.marks.view",
      "evaluation.marks.enter",
      "evaluation.marks.import",
      "imports.job.view"
    ],
    "templateKey": "org_admin",
    "customized": false,
    "createdAt": "2026-12-24T07:57:48.511Z",
    "updatedAt": "2026-12-24T07:57:48.511Z",
    "_count": {
      "users": 1
    },
    "predefined": true,
    "assignable": true,
    "editable": false,
    "defaultPermissions": [
      "platform.organization.view",
      "platform.organization.update",
      "platform.branch.view",
      "platform.branch.update",
      "access.user.view",
      "access.user.create",
      "access.user.update",
      "access.role.view",
      "access.role.create",
      "access.role.update",
      "access.role.delete",
      "audit.log.view",
      "academic.year.view",
      "academic.year.create",
      "academic.year.update",
      "academic.year.delete",
      "academic.structure.view",
      "academic.structure.create",
      "academic.structure.update",
      "academic.structure.delete",
      "academic.subject.view",
      "academic.subject.create",
      "academic.subject.update",
      "academic.subject.delete",
      "academic.calendar.view",
      "academic.calendar.create",
      "academic.calendar.update",
      "academic.calendar.delete",
      "students.student.view",
      "students.student.create",
      "students.student.update",
      "students.student.delete",
      "students.student.import",
      "students.student.export",
      "students.sensitive.view",
      "students.enrolment.promote",
      "students.enrolment.transfer",
      "students.document.view",
      "students.document.create",
      "students.document.update",
      "students.document.delete",
      "students.settings.view",
      "students.settings.update",
      "attendance.record.view",
      "attendance.record.mark",
      "attendance.record.correct",
      "attendance.record.unlock",
      "attendance.record.import",
      "attendance.staff.view",
      "attendance.staff.mark",
      "attendance.staff.self",
      "attendance.leave.view",
      "attendance.leave.request",
      "attendance.leave.approve",
      "attendance.calendar.view",
      "attendance.calendar.update",
      "attendance.alert.view",
      "attendance.alert.update",
      "attendance.policy.view",
      "attendance.policy.update",
      "attendance.device.view",
      "attendance.device.create",
      "attendance.device.update",
      "attendance.device.delete",
      "attendance.report.view",
      "attendance.report.export",
      "evaluation.settings.view",
      "evaluation.settings.update",
      "evaluation.exam.view",
      "evaluation.exam.create",
      "evaluation.exam.update",
      "evaluation.exam.delete",
      "evaluation.marks.view",
      "evaluation.marks.enter",
      "evaluation.marks.import",
      "imports.job.view"
    ]
  },
  {
    "id": "01a2a70e-6662-7162-b70e-a3f702ab3ecb",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Director",
    "description": "Sees everything in every branch, with filters by branch, class, group, stream and section",
    "permissions": [
      "platform.organization.view",
      "platform.branch.view",
      "access.user.view",
      "access.role.view",
      "audit.log.view",
      "academic.year.view",
      "academic.structure.view",
      "academic.subject.view",
      "academic.calendar.view",
      "students.student.view",
      "students.sensitive.view",
      "students.document.view",
      "students.settings.view",
      "attendance.record.view",
      "attendance.staff.view",
      "attendance.leave.view",
      "attendance.calendar.view",
      "attendance.alert.view",
      "attendance.policy.view",
      "attendance.device.view",
      "attendance.report.view",
      "evaluation.settings.view",
      "evaluation.exam.view",
      "evaluation.marks.view",
      "imports.job.view",
      "platform.branch.update",
      "students.student.export",
      "attendance.report.export",
      "attendance.staff.self"
    ],
    "templateKey": "director",
    "customized": false,
    "createdAt": "2026-12-24T07:57:48.514Z",
    "updatedAt": "2026-12-24T07:57:48.514Z",
    "_count": {
      "users": 0
    },
    "predefined": true,
    "assignable": true,
    "editable": true,
    "defaultPermissions": [
      "platform.organization.view",
      "platform.branch.view",
      "access.user.view",
      "access.role.view",
      "audit.log.view",
      "academic.year.view",
      "academic.structure.view",
      "academic.subject.view",
      "academic.calendar.view",
      "students.student.view",
      "students.sensitive.view",
      "students.document.view",
      "students.settings.view",
      "attendance.record.view",
      "attendance.staff.view",
      "attendance.leave.view",
      "attendance.calendar.view",
      "attendance.alert.view",
      "attendance.policy.view",
      "attendance.device.view",
      "attendance.report.view",
      "evaluation.settings.view",
      "evaluation.exam.view",
      "evaluation.marks.view",
      "imports.job.view",
      "platform.branch.update",
      "students.student.export",
      "attendance.report.export",
      "attendance.staff.self"
    ]
  },
  {
    "id": "01a2a70e-6664-7661-ad18-edffc9aabdcf",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Principal",
    "description": "Runs a branch: academics, students, promotion and attendance",
    "permissions": [
      "platform.organization.view",
      "platform.branch.view",
      "access.user.view",
      "access.user.create",
      "access.user.update",
      "access.role.view",
      "audit.log.view",
      "academic.year.view",
      "academic.structure.view",
      "academic.structure.create",
      "academic.structure.update",
      "academic.structure.delete",
      "academic.subject.view",
      "academic.calendar.view",
      "academic.calendar.create",
      "academic.calendar.update",
      "academic.calendar.delete",
      "students.student.view",
      "students.student.create",
      "students.student.update",
      "students.student.import",
      "students.student.export",
      "students.sensitive.view",
      "students.enrolment.transfer",
      "students.document.view",
      "students.document.create",
      "students.document.update",
      "students.document.delete",
      "attendance.record.view",
      "attendance.record.mark",
      "attendance.record.correct",
      "attendance.record.unlock",
      "attendance.record.import",
      "attendance.policy.view",
      "attendance.policy.update",
      "attendance.device.view",
      "attendance.device.create",
      "attendance.device.update",
      "attendance.device.delete",
      "attendance.report.view",
      "attendance.report.export",
      "attendance.staff.view",
      "attendance.staff.mark",
      "attendance.staff.self",
      "attendance.leave.view",
      "attendance.leave.request",
      "attendance.leave.approve",
      "attendance.calendar.view",
      "attendance.calendar.update",
      "attendance.alert.view",
      "attendance.alert.update",
      "imports.job.view",
      "evaluation.exam.view",
      "evaluation.marks.view",
      "evaluation.marks.enter",
      "evaluation.marks.import",
      "students.enrolment.promote",
      "students.settings.view",
      "evaluation.settings.view",
      "evaluation.exam.create",
      "evaluation.exam.update",
      "evaluation.exam.delete"
    ],
    "templateKey": "principal",
    "customized": false,
    "createdAt": "2026-12-24T07:57:48.517Z",
    "updatedAt": "2026-12-24T07:57:48.517Z",
    "_count": {
      "users": 0
    },
    "predefined": true,
    "assignable": true,
    "editable": true,
    "defaultPermissions": [
      "platform.organization.view",
      "platform.branch.view",
      "access.user.view",
      "access.user.create",
      "access.user.update",
      "access.role.view",
      "audit.log.view",
      "academic.year.view",
      "academic.structure.view",
      "academic.structure.create",
      "academic.structure.update",
      "academic.structure.delete",
      "academic.subject.view",
      "academic.calendar.view",
      "academic.calendar.create",
      "academic.calendar.update",
      "academic.calendar.delete",
      "students.student.view",
      "students.student.create",
      "students.student.update",
      "students.student.import",
      "students.student.export",
      "students.sensitive.view",
      "students.enrolment.transfer",
      "students.document.view",
      "students.document.create",
      "students.document.update",
      "students.document.delete",
      "attendance.record.view",
      "attendance.record.mark",
      "attendance.record.correct",
      "attendance.record.unlock",
      "attendance.record.import",
      "attendance.policy.view",
      "attendance.policy.update",
      "attendance.device.view",
      "attendance.device.create",
      "attendance.device.update",
      "attendance.device.delete",
      "attendance.report.view",
      "attendance.report.export",
      "attendance.staff.view",
      "attendance.staff.mark",
      "attendance.staff.self",
      "attendance.leave.view",
      "attendance.leave.request",
      "attendance.leave.approve",
      "attendance.calendar.view",
      "attendance.calendar.update",
      "attendance.alert.view",
      "attendance.alert.update",
      "imports.job.view",
      "evaluation.exam.view",
      "evaluation.marks.view",
      "evaluation.marks.enter",
      "evaluation.marks.import",
      "students.enrolment.promote",
      "students.settings.view",
      "evaluation.settings.view",
      "evaluation.exam.create",
      "evaluation.exam.update",
      "evaluation.exam.delete"
    ]
  }
]
```

</details>

<details><summary><code>POST /api/v1/users</code></summary>

Request: `POST /api/v1/users`

```json
{
  "name": "Ravi Kumar",
  "email": "ravi@srividya.example",
  "password": "Welcome@123",
  "roles": [
    {
      "roleId": "01a2a70e-6668-7642-9c0d-7da976f43944",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
    }
  ]
}
```

Response `201`:

```json
{
  "id": "01a2a70e-74f9-7b42-b034-86eab5777055",
  "name": "Ravi Kumar",
  "email": "ravi@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T07:57:52.249Z",
  "roles": [
    {
      "id": "01a2a70e-74f9-7b42-b034-870f666ab3b5",
      "role": {
        "id": "01a2a70e-6668-7642-9c0d-7da976f43944",
        "name": "Branch admin"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/roles</code></summary>

Request: `POST /api/v1/users/01a2a70e-754f-7793-8c0e-0c33f1b5e05d/roles`

```json
{
  "roleId": "01a2a70e-666b-7092-b1c3-01e29ca3377e",
  "branchId": "01a2a70e-66e4-7540-9d43-820028298b74"
}
```

Response `201`:

```json
{
  "id": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T07:57:52.335Z",
  "roles": [
    {
      "id": "01a2a70e-754f-7793-8c0e-0c5123e5ee19",
      "role": {
        "id": "01a2a70e-666d-7832-98e7-0561c4b6b7db",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      }
    },
    {
      "id": "01a2a70e-7687-7de1-8fe3-067df8db0492",
      "role": {
        "id": "01a2a70e-666b-7092-b1c3-01e29ca3377e",
        "name": "Senior faculty"
      },
      "branch": {
        "id": "01a2a70e-66e4-7540-9d43-820028298b74",
        "name": "Ameerpet Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/users</code></summary>

Request: `GET /api/v1/users`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
      "name": "Jaya Sri",
      "email": "jaya@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null,
      "createdAt": "2026-12-24T07:57:52.335Z",
      "roles": [
        {
          "id": "01a2a70e-754f-7793-8c0e-0c5123e5ee19",
          "role": {
            "id": "01a2a70e-666d-7832-98e7-0561c4b6b7db",
            "name": "Junior faculty"
          },
          "branch": {
            "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
            "name": "KPHB Campus"
          }
        }
      ]
    },
    {
      "id": "01a2a70e-66be-7872-bb69-39d52f461142",
      "name": "Lakshmi Prasad",
      "email": "admin@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": "2026-12-24T07:57:51.559Z",
      "createdAt": "2026-12-24T07:57:48.606Z",
      "roles": [
        {
          "id": "01a2a70e-66be-7872-bb69-39f395b4fb34",
          "role": {
            "id": "01a2a70e-665f-7732-9700-7b08c96540b6",
            "name": "Organization admin"
          },
          "branch": null
        }
      ]
    },
    {
      "id": "01a2a70e-75f6-7050-ab29-3ba1358f47e2",
      "name": "Naveen DTP",
      "email": "naveen@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null,
      "createdAt": "2026-12-24T07:57:52.503Z",
      "roles": [
        {
          "id": "01a2a70e-75f6-7050-ab29-3bcf7b81dfe5",
          "role": {
            "id": "01a2a70e-666f-7972-9bc6-4e8b77b8e283",
            "name": "DTP operator"
          },
          "branch": {
            "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
            "name": "KPHB Campus"
          }
        }
      ]
    }
  ],
  "total": 6,
  "page": 1,
  "pageSize": 20
}
```

</details>

<details><summary><code>GET /api/v1/users/{id}</code></summary>

Request: `GET /api/v1/users/01a2a70e-754f-7793-8c0e-0c33f1b5e05d`

Response `200`:

```json
{
  "id": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
  "name": "Jaya Sri",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T07:57:52.335Z",
  "roles": [
    {
      "id": "01a2a70e-754f-7793-8c0e-0c5123e5ee19",
      "role": {
        "id": "01a2a70e-666d-7832-98e7-0561c4b6b7db",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>PATCH /api/v1/users/{id}</code></summary>

Request: `PATCH /api/v1/users/01a2a70e-754f-7793-8c0e-0c33f1b5e05d`

```json
{
  "name": "Jaya Sri K."
}
```

Response `200`:

```json
{
  "id": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T07:57:52.335Z",
  "roles": [
    {
      "id": "01a2a70e-754f-7793-8c0e-0c5123e5ee19",
      "role": {
        "id": "01a2a70e-666d-7832-98e7-0561c4b6b7db",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>DELETE /api/v1/users/{id}/roles/{assignmentId}</code></summary>

Request: `DELETE /api/v1/users/01a2a70e-754f-7793-8c0e-0c33f1b5e05d/roles/01a2a70e-7687-7de1-8fe3-067df8db0492`

Response `200`:

```json
{
  "id": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T07:57:52.335Z",
  "roles": [
    {
      "id": "01a2a70e-754f-7793-8c0e-0c5123e5ee19",
      "role": {
        "id": "01a2a70e-666d-7832-98e7-0561c4b6b7db",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/deactivate</code></summary>

Request: `POST /api/v1/users/01a2a70e-764d-7843-a7bc-a447b60a3799/deactivate`

Response `200`:

```json
{
  "id": "01a2a70e-764d-7843-a7bc-a447b60a3799",
  "name": "Temp Clerk",
  "email": "temp@srividya.example",
  "status": "INACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T07:57:52.589Z",
  "roles": [
    {
      "id": "01a2a70e-764d-7843-a7bc-a4616248ed50",
      "role": {
        "id": "01a2a70e-666f-7972-9bc6-4e8b77b8e283",
        "name": "DTP operator"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/activate</code></summary>

Request: `POST /api/v1/users/01a2a70e-764d-7843-a7bc-a447b60a3799/activate`

Response `200`:

```json
{
  "id": "01a2a70e-764d-7843-a7bc-a447b60a3799",
  "name": "Temp Clerk",
  "email": "temp@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T07:57:52.589Z",
  "roles": [
    {
      "id": "01a2a70e-764d-7843-a7bc-a4616248ed50",
      "role": {
        "id": "01a2a70e-666f-7972-9bc6-4e8b77b8e283",
        "name": "DTP operator"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/reset-password</code></summary>

Request: `POST /api/v1/users/01a2a70e-764d-7843-a7bc-a447b60a3799/reset-password`

Response `200`:

```json
{
  "user": {
    "id": "01a2a70e-764d-7843-a7bc-a447b60a3799",
    "name": "Temp Clerk",
    "email": "temp@srividya.example"
  },
  "temporaryPassword": "CSAU-5sBX-RKkZ"
}
```

</details>

<details><summary><code>GET /api/v1/permissions</code></summary>

Request: `GET /api/v1/permissions`

Response `200`:

```json
[
  {
    "key": "platform.organization",
    "module": null,
    "group": "Organization",
    "label": "Organization details",
    "actions": [
      "view",
      "update"
    ],
    "available": true
  },
  {
    "key": "platform.branch",
    "module": null,
    "group": "Organization",
    "label": "Branches",
    "actions": [
      "view",
      "update"
    ],
    "available": true
  },
  {
    "key": "access.user",
    "module": null,
    "group": "Users and roles",
    "label": "Users",
    "actions": [
      "view",
      "create",
      "update"
    ],
    "available": true
  }
]
```

</details>

<details><summary><code>POST /api/v1/roles</code></summary>

Request: `POST /api/v1/roles`

```json
{
  "name": "Hostel warden",
  "description": "Sees students and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ]
}
```

Response `201`:

```json
{
  "id": "01a2a70e-7492-7a62-b687-8927cb3cb1f7",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Hostel warden",
  "description": "Sees students and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-24T07:57:52.146Z",
  "updatedAt": "2026-12-24T07:57:52.146Z"
}
```

</details>

<details><summary><code>GET /api/v1/roles/{id}</code></summary>

Request: `GET /api/v1/roles/01a2a70e-7492-7a62-b687-8927cb3cb1f7`

Response `200`:

```json
{
  "id": "01a2a70e-7492-7a62-b687-8927cb3cb1f7",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Hostel warden",
  "description": "Sees students and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-24T07:57:52.146Z",
  "updatedAt": "2026-12-24T07:57:52.146Z",
  "_count": {
    "users": 0
  },
  "predefined": false,
  "assignable": true,
  "editable": true,
  "defaultPermissions": null
}
```

</details>

<details><summary><code>PATCH /api/v1/roles/{id}</code></summary>

Request: `PATCH /api/v1/roles/01a2a70e-7492-7a62-b687-8927cb3cb1f7`

```json
{
  "description": "Sees students of the hostel and marks attendance"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-7492-7a62-b687-8927cb3cb1f7",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Hostel warden",
  "description": "Sees students of the hostel and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-24T07:57:52.146Z",
  "updatedAt": "2026-12-24T07:57:52.157Z"
}
```

</details>

<details><summary><code>POST /api/v1/roles/{id}/reset</code></summary>

Request: `POST /api/v1/roles/01a2a70e-666d-7832-98e7-0561c4b6b7db/reset`

Response `200`:

```json
{
  "id": "01a2a70e-666d-7832-98e7-0561c4b6b7db",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Junior faculty",
  "description": "Teaches and marks attendance",
  "permissions": [
    "platform.branch.view",
    "academic.year.view",
    "academic.structure.view",
    "academic.subject.view",
    "academic.calendar.view",
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark",
    "attendance.calendar.view",
    "attendance.staff.self",
    "attendance.leave.request",
    "evaluation.exam.view",
    "evaluation.marks.view",
    "evaluation.marks.enter"
  ],
  "templateKey": "junior_faculty",
  "customized": false,
  "createdAt": "2026-12-24T07:57:48.525Z",
  "updatedAt": "2026-12-24T07:57:52.164Z",
  "_count": {
    "users": 0
  },
  "predefined": true,
  "assignable": true,
  "editable": true,
  "defaultPermissions": [
    "platform.branch.view",
    "academic.year.view",
    "academic.structure.view",
    "academic.subject.view",
    "academic.calendar.view",
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark",
    "attendance.calendar.view",
    "attendance.staff.self",
    "attendance.leave.request",
    "evaluation.exam.view",
    "evaluation.marks.view",
    "evaluation.marks.enter"
  ]
}
```

</details>

<details><summary><code>DELETE /api/v1/roles/{id}</code></summary>

Request: `DELETE /api/v1/roles/01a2a70e-7492-7a62-b687-8927cb3cb1f7`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/organization</code></summary>

Request: `GET /api/v1/organization`

Response `200`:

```json
{
  "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Sri Vidya Junior College",
  "slug": "sri-vidya",
  "code": "SVJC",
  "type": "INTERMEDIATE",
  "contactName": "K. Ramesh",
  "contactEmail": "office@srividya.example",
  "contactPhone": "9848012399",
  "status": "ACTIVE",
  "levelNames": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ],
  "weeklyOffDays": [
    0
  ],
  "timeZone": "Asia/Kolkata",
  "admissionNumbering": "MANUAL",
  "admissionNoPattern": null,
  "createdAt": "2026-12-24T07:57:48.497Z",
  "updatedAt": "2026-12-24T07:57:48.789Z",
  "yearLevel": 1,
  "modules": [
    {
      "key": "academic",
      "name": "Academic"
    },
    {
      "key": "students",
      "name": "Students"
    },
    {
      "key": "attendance",
      "name": "Attendance"
    }
  ]
}
```

Request: `GET /api/v1/organization`

Response `403`:

```json
{
  "message": "Your role needs the permission \"platform.organization.view\"",
  "error": "Forbidden",
  "statusCode": 403
}
```

</details>

<details><summary><code>PATCH /api/v1/organization</code></summary>

Request: `PATCH /api/v1/organization`

```json
{
  "contactName": "K. Ramesh (Office)"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Sri Vidya Junior College",
  "slug": "sri-vidya",
  "code": "SVJC",
  "type": "INTERMEDIATE",
  "contactName": "K. Ramesh (Office)",
  "contactEmail": "office@srividya.example",
  "contactPhone": "9848012399",
  "status": "ACTIVE",
  "levelNames": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ],
  "weeklyOffDays": [
    0
  ],
  "timeZone": "Asia/Kolkata",
  "admissionNumbering": "MANUAL",
  "admissionNoPattern": null,
  "createdAt": "2026-12-24T07:57:48.497Z",
  "updatedAt": "2026-12-24T07:57:51.606Z"
}
```

</details>

<details><summary><code>GET /api/v1/organization/settings</code></summary>

Request: `GET /api/v1/organization/settings`

Response `200`:

```json
{
  "id": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Sri Vidya Junior College",
  "code": "SVJC",
  "type": "INTERMEDIATE",
  "levelNames": [
    "Year",
    "Group",
    "Stream",
    "Section"
  ],
  "weeklyOffDays": [
    0
  ],
  "timeZone": "Asia/Kolkata",
  "admissionNumbering": "MANUAL",
  "admissionNoPattern": null,
  "yearLevel": 1
}
```

</details>

<details><summary><code>GET /api/v1/branches/{id}</code></summary>

Request: `GET /api/v1/branches/01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
{
  "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "KPHB Campus",
  "code": "KPHB",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:57:48.637Z",
  "updatedAt": "2026-12-24T07:57:48.637Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/branches/{id}</code></summary>

Request: `PATCH /api/v1/branches/01a2a70e-66e4-7540-9d43-820028298b74`

```json
{
  "name": "Ameerpet Campus"
}
```

Response `200`:

```json
{
  "id": "01a2a70e-66e4-7540-9d43-820028298b74",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Ameerpet Campus",
  "code": "AMP",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:57:48.644Z",
  "updatedAt": "2026-12-24T07:57:51.654Z"
}
```

</details>

<details><summary><code>GET /api/v1/audit-logs</code></summary>

Request: `GET /api/v1/audit-logs?page=1&pageSize=3`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a70f-7ab1-7ca2-b967-bc7a1f928453",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "actorType": "user",
      "actorId": "01a2a70e-66be-7872-bb69-39d52f461142",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "action": "enrol",
      "entity": "student",
      "entityId": "01a2a70f-7a96-7a73-badf-5491b0acb8bc",
      "details": {
        "year": "2026-27",
        "rollNo": "40",
        "section": "A"
      },
      "createdAt": "2026-12-24T07:58:59.249Z"
    },
    {
      "id": "01a2a70f-7a97-7c51-b40d-648480b00fa8",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "actorType": "user",
      "actorId": "01a2a70e-66be-7872-bb69-39d52f461142",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "action": "admit",
      "entity": "student",
      "entityId": "01a2a70f-7a96-7a73-badf-5491b0acb8bc",
      "details": {
        "fullName": "Kiran Teja",
        "admissionNo": "SVJC/26/0009"
      },
      "createdAt": "2026-12-24T07:58:59.223Z"
    },
    {
      "id": "01a2a70f-7a86-7830-a4db-7d676d30983e",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "actorType": "user",
      "actorId": "01a2a70e-66be-7872-bb69-39d52f461142",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "action": "undo promotion",
      "entity": "students",
      "entityId": "01a2a70f-7a6d-7033-bfb2-4dc91e0cf271",
      "details": {
        "students": 2
      },
      "createdAt": "2026-12-24T07:58:59.206Z"
    }
  ],
  "total": 207,
  "page": 1,
  "pageSize": 3
}
```

</details>

## 5. Admit students

**Organization or branch admin, DTP operator.** Set how admission numbers are made, admit one student with a section and a parent, or import a whole section from a CSV. Then collect documents.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `PUT` | `/api/v1/organization/admission-numbering` | Set how admission numbers are made | Permission `students.settings.update` |
| 2 | `POST` | `/api/v1/document-types` | Create a document type | Permission `students.settings.update` |
| 3 | `POST` | `/api/v1/students` | Admit a student | Permission `students.student.create` |
| 4 | `GET` | `/api/v1/students` | List and search students | Permission `students.student.view` |
| 5 | `GET` | `/api/v1/students/{id}` | Get a student with guardians and placements | Permission `students.student.view` |
| 6 | `POST` | `/api/v1/students/{id}/guardians` | Add a guardian to a student | Permission `students.student.update` |
| 7 | `POST` | `/api/v1/students/{id}/documents` | Upload a student's document (PDF, JPEG or PNG) | Permission `students.document.create` |
| 8 | `POST` | `/api/v1/students/import` | Import students into a section (check first with dryRun) | Permission `students.student.import` |
| 9 | `GET` | `/api/v1/students/imports/{id}` | One student import with its excluded rows | Permission `students.student.import` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `PATCH` | `/api/v1/students/{id}` | Edit a student | Permission `students.student.update` |
| `DELETE` | `/api/v1/students/{id}` | Delete a student entered by mistake | Permission `students.student.delete` |
| `GET` | `/api/v1/guardians` | Find guardians by phone | Permission `students.student.view` |
| `PATCH` | `/api/v1/students/{id}/guardians/{guardianId}` | Edit a student's guardian | Permission `students.student.update` |
| `DELETE` | `/api/v1/students/{id}/guardians/{guardianId}` | Remove a guardian from a student | Permission `students.student.update` |
| `POST` | `/api/v1/students/{id}/enrolments` | Place a student in a section | Permission `students.student.update` |
| `PATCH` | `/api/v1/students/{id}/enrolments/{enrolmentId}` | Change a roll number | Permission `students.student.update` |
| `POST` | `/api/v1/students/{id}/change-section` | Move a student to another section | Permission `students.enrolment.transfer` |
| `POST` | `/api/v1/students/{id}/change-branch` | Move a student to another branch | Permission `students.enrolment.transfer` |
| `GET` | `/api/v1/students/imports` | List student imports (IMP-0001 …) | Permission `students.student.import` |
| `GET` | `/api/v1/document-types` | List document types | Permission `students.document.view` |
| `PATCH` | `/api/v1/document-types/{id}` | Edit a document type | Permission `students.settings.update` |
| `DELETE` | `/api/v1/document-types/{id}` | Delete a document type | Permission `students.settings.update` |
| `GET` | `/api/v1/students/{id}/documents` | List a student's documents | Permission `students.document.view` |
| `PATCH` | `/api/v1/students/{id}/documents/{docId}` | Verify or reject a document | Permission `students.document.update` |
| `GET` | `/api/v1/students/{id}/documents/{docId}/file` | Download a document | Permission `students.document.view` |
| `DELETE` | `/api/v1/students/{id}/documents/{docId}` | Delete a document | Permission `students.document.delete` |

<details><summary><code>PUT /api/v1/organization/admission-numbering</code></summary>

Request: `PUT /api/v1/organization/admission-numbering`

```json
{
  "mode": "AUTOMATIC",
  "pattern": "{CODE}/{YY}/{SEQ:4}"
}
```

Response `200`:

```json
{
  "mode": "AUTOMATIC",
  "pattern": "{CODE}/{YY}/{SEQ:4}",
  "example": "SVJC/26/0001"
}
```

</details>

<details><summary><code>POST /api/v1/document-types</code></summary>

Request: `POST /api/v1/document-types`

```json
{
  "name": "Transfer certificate",
  "isRequired": true,
  "visibleInPortal": true
}
```

Response `201`:

```json
{
  "id": "01a2a70f-6b1e-7202-8eea-415fe7d5371f",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Transfer certificate",
  "isRequired": true,
  "visibleInPortal": true,
  "isActive": true,
  "createdAt": "2026-12-24T07:58:55.263Z",
  "updatedAt": "2026-12-24T07:58:55.263Z"
}
```

</details>

<details><summary><code>POST /api/v1/students</code></summary>

Request: `POST /api/v1/students`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "admissionDate": "2026-06-10",
  "enrolment": {
    "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
    "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105"
  },
  "guardians": [
    {
      "fullName": "Srinivas Reddy",
      "relation": "FATHER",
      "phone": "9000000001",
      "isPrimary": true
    }
  ],
  "fullName": "Aarav Reddy",
  "surname": "Reddy",
  "dateOfBirth": "2010-03-15",
  "gender": "MALE",
  "bloodGroup": "B+",
  "phone": "9000000001",
  "address": "Plot 12, KPHB Colony, Hyderabad",
  "category": "BC_B",
  "residence": "DAY_SCHOLAR",
  "previousBoard": "SSC",
  "previousPercentage": 92.5
}
```

Response `201`:

```json
{
  "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "admissionNo": "SVJC/26/0001",
  "admissionDate": "2026-06-10T00:00:00.000Z",
  "fullName": "Aarav Reddy",
  "surname": "Reddy",
  "dateOfBirth": "2010-03-15T00:00:00.000Z",
  "gender": "MALE",
  "bloodGroup": "B+",
  "phone": "9000000001",
  "alternatePhone": null,
  "email": null,
  "address": "Plot 12, KPHB Colony, Hyderabad",
  "permanentAddress": null,
  "area": null,
  "aadhaar": null,
  "category": "BC_B",
  "subCaste": null,
  "residence": "DAY_SCHOLAR",
  "busFacility": false,
  "pickupPoint": null,
  "previousInstitution": null,
  "previousBoard": "SSC",
  "hallTicketNo": null,
  "previousPercentage": "92.5",
  "previousGrade": null,
  "admissionTestNo": null,
  "admissionTestMarks": null,
  "medicalCondition": null,
  "remarks": null,
  "topRanker": false,
  "learnerLevel": null,
  "importRunId": null,
  "importRow": null,
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:58:55.322Z",
  "updatedAt": "2026-12-24T07:58:55.322Z",
  "guardians": [
    {
      "id": "01a2a70f-6b60-7f33-873b-e5756aa5fe27",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "guardianId": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T07:58:55.325Z",
        "updatedAt": "2026-12-24T07:58:55.325Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e93ba5d0691a",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-24T07:58:55.322Z",
      "updatedAt": "2026-12-24T07:58:55.322Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e928c62f0e37",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:55.322Z"
    }
  ],
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

<details><summary><code>GET /api/v1/students</code></summary>

Request: `GET /api/v1/students?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "admissionNo": "SVJC/26/0001",
      "fullName": "Aarav Reddy",
      "surname": "Reddy",
      "gender": "MALE",
      "phone": "9000000001",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
          "name": "2026-27"
        },
        "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
        "rollNo": null,
        "status": "ACTIVE"
      }
    },
    {
      "id": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "surname": "Sharma",
      "gender": "FEMALE",
      "phone": "9000000002",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
          "name": "2026-27"
        },
        "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
        "rollNo": null,
        "status": "ACTIVE"
      }
    },
    {
      "id": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
      "admissionNo": "SVJC/26/0003",
      "fullName": "Charan Naidu",
      "surname": "Naidu",
      "gender": "MALE",
      "phone": "9000000003",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
          "name": "2026-27"
        },
        "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
        "rollNo": null,
        "status": "ACTIVE"
      }
    }
  ],
  "total": 5,
  "page": 1,
  "pageSize": 20
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}</code></summary>

Request: `GET /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c`

Response `200`:

```json
{
  "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "admissionNo": "SVJC/26/0001",
  "admissionDate": "2026-06-10T00:00:00.000Z",
  "fullName": "Aarav Reddy",
  "surname": "Reddy",
  "dateOfBirth": "2010-03-15T00:00:00.000Z",
  "gender": "MALE",
  "bloodGroup": "B+",
  "phone": "9000000001",
  "alternatePhone": null,
  "email": null,
  "address": "Plot 12, KPHB Colony, Hyderabad",
  "permanentAddress": null,
  "area": null,
  "aadhaar": null,
  "category": "BC_B",
  "subCaste": null,
  "residence": "DAY_SCHOLAR",
  "busFacility": false,
  "pickupPoint": null,
  "previousInstitution": null,
  "previousBoard": "SSC",
  "hallTicketNo": null,
  "previousPercentage": "92.5",
  "previousGrade": null,
  "admissionTestNo": null,
  "admissionTestMarks": null,
  "medicalCondition": null,
  "remarks": null,
  "topRanker": false,
  "learnerLevel": null,
  "importRunId": null,
  "importRow": null,
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:58:55.322Z",
  "updatedAt": "2026-12-24T07:58:55.322Z",
  "guardians": [
    {
      "id": "01a2a70f-6b60-7f33-873b-e5756aa5fe27",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "guardianId": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T07:58:55.325Z",
        "updatedAt": "2026-12-24T07:58:55.325Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e93ba5d0691a",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-24T07:58:55.322Z",
      "updatedAt": "2026-12-24T07:58:55.322Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e928c62f0e37",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:55.322Z"
    }
  ],
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

Request: `GET /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c`

Response `404`:

```json
{
  "message": "Student not found",
  "error": "Not Found",
  "statusCode": 404
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/guardians</code></summary>

Request: `POST /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/guardians`

```json
{
  "fullName": "Padma Reddy",
  "relation": "MOTHER",
  "phone": "9000000011"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-6c90-70c0-a7cf-1b7b7d42f54c",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "guardianId": "01a2a70f-6c8f-7f83-9a98-e8a8d1aac83a",
  "relation": "MOTHER",
  "isPrimary": false,
  "guardian": {
    "id": "01a2a70f-6c8f-7f83-9a98-e8a8d1aac83a",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "fullName": "Padma Reddy",
    "phone": "9000000011",
    "email": null,
    "occupation": null,
    "createdAt": "2026-12-24T07:58:55.631Z",
    "updatedAt": "2026-12-24T07:58:55.631Z"
  }
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/documents</code></summary>

Request: `POST /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/documents`

Form fields (multipart):
```
{
  "documentTypeId": "01a2a70f-6b1e-7202-8eea-415fe7d5371f",
  "file": "<file transfer-certificate.pdf>"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-6d32-7231-88bf-7ba9e4c4f58f",
  "status": "UPLOADED",
  "note": null,
  "uploadedByName": "Lakshmi Prasad",
  "verifiedByName": null,
  "verifiedAt": null,
  "createdAt": "2026-12-24T07:58:55.795Z",
  "documentType": {
    "id": "01a2a70f-6b1e-7202-8eea-415fe7d5371f",
    "name": "Transfer certificate",
    "visibleInPortal": true
  },
  "file": {
    "id": "01a2a70f-6d2f-70e1-900b-373cf0f2b563",
    "originalName": "transfer-certificate.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 125
  }
}
```

</details>

<details><summary><code>POST /api/v1/students/import</code></summary>

Request: `POST /api/v1/students/import`

```json
{
  "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "sectionId": "01a2a70e-737a-7e10-afb9-492dda031cc4",
  "fileName": "section-b.csv",
  "rows": [
    {
      "fullName": "Gopi Krishna",
      "dateOfBirth": "2010-01-20",
      "gender": "MALE",
      "admissionDate": "2026-06-15",
      "fatherName": "Rama Krishna",
      "fatherPhone": "9000000021",
      "rollNo": "21"
    },
    {
      "fullName": "Harika",
      "dateOfBirth": "2010-02-30",
      "gender": "FEMALE"
    }
  ]
}
```

Response `200`:

```json
{
  "dryRun": false,
  "total": 2,
  "importable": 1,
  "excludedCount": 1,
  "excluded": [
    {
      "row": 3,
      "admissionNo": null,
      "fullName": "Harika",
      "reasons": [
        "admissionDate is empty",
        "dateOfBirth \"2010-02-30\" is not a date (2026-06-01 or 01/06/2026)"
      ],
      "values": {
        "fullName": "Harika",
        "dateOfBirth": "2010-02-30",
        "gender": "FEMALE"
      }
    }
  ],
  "imported": 1,
  "run": {
    "id": "01a2a70f-6cef-7333-a688-6ec775764522",
    "code": "IMP-0001"
  }
}
```

</details>

<details><summary><code>GET /api/v1/students/imports/{id}</code></summary>

Request: `GET /api/v1/students/imports/01a2a70f-6cef-7333-a688-6ec775764522`

Response `200`:

```json
{
  "id": "01a2a70f-6cef-7333-a688-6ec775764522",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "number": 1,
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "sectionId": "01a2a70e-737a-7e10-afb9-492dda031cc4",
  "fileName": "section-b.csv",
  "totalRows": 2,
  "importedCount": 1,
  "excludedCount": 1,
  "excludedRows": [
    {
      "row": 3,
      "values": {
        "gender": "FEMALE",
        "fullName": "Harika",
        "dateOfBirth": "2010-02-30"
      },
      "reasons": [
        "admissionDate is empty",
        "dateOfBirth \"2010-02-30\" is not a date (2026-06-01 or 01/06/2026)"
      ],
      "fullName": "Harika",
      "admissionNo": null
    }
  ],
  "importedBy": "01a2a70e-75f6-7050-ab29-3ba1358f47e2",
  "createdAt": "2026-12-24T07:58:55.728Z",
  "code": "IMP-0001",
  "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
  "branchName": "KPHB Campus",
  "academicYearName": "2026-27",
  "importedByName": "Naveen DTP",
  "students": [
    {
      "id": "01a2a70f-6cf2-7023-a749-88fd58cf758e",
      "admissionNo": "SVJC/26/0007",
      "fullName": "Gopi Krishna",
      "importRow": 2,
      "status": "ACTIVE",
      "missing": [
        "phone",
        "email",
        "address",
        "aadhaar"
      ]
    }
  ]
}
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}</code></summary>

Request: `PATCH /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c`

```json
{
  "pickupPoint": "KPHB Metro",
  "busFacility": true,
  "learnerLevel": "EXPERT",
  "topRanker": true
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "admissionNo": "SVJC/26/0001",
  "admissionDate": "2026-06-10T00:00:00.000Z",
  "fullName": "Aarav Reddy",
  "surname": "Reddy",
  "dateOfBirth": "2010-03-15T00:00:00.000Z",
  "gender": "MALE",
  "bloodGroup": "B+",
  "phone": "9000000001",
  "alternatePhone": null,
  "email": null,
  "address": "Plot 12, KPHB Colony, Hyderabad",
  "permanentAddress": null,
  "area": null,
  "aadhaar": null,
  "category": "BC_B",
  "subCaste": null,
  "residence": "DAY_SCHOLAR",
  "busFacility": true,
  "pickupPoint": "KPHB Metro",
  "previousInstitution": null,
  "previousBoard": "SSC",
  "hallTicketNo": null,
  "previousPercentage": "92.5",
  "previousGrade": null,
  "admissionTestNo": null,
  "admissionTestMarks": null,
  "medicalCondition": null,
  "remarks": null,
  "topRanker": true,
  "learnerLevel": "EXPERT",
  "importRunId": null,
  "importRow": null,
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:58:55.322Z",
  "updatedAt": "2026-12-24T07:58:55.609Z",
  "guardians": [
    {
      "id": "01a2a70f-6b60-7f33-873b-e5756aa5fe27",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "guardianId": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T07:58:55.325Z",
        "updatedAt": "2026-12-24T07:58:55.325Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e93ba5d0691a",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-24T07:58:55.322Z",
      "updatedAt": "2026-12-24T07:58:55.322Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e928c62f0e37",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:55.322Z"
    }
  ],
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

<details><summary><code>DELETE /api/v1/students/{id}</code></summary>

Request: `DELETE /api/v1/students/01a2a70f-6ebb-7051-bdf8-205f5ed0ae6d`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/guardians</code></summary>

Request: `GET /api/v1/guardians?phone=9000000001`

Response `200`:

```json
[
  {
    "id": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "fullName": "Srinivas Reddy",
    "phone": "9000000001",
    "email": null,
    "occupation": null,
    "createdAt": "2026-12-24T07:58:55.325Z",
    "updatedAt": "2026-12-24T07:58:55.325Z",
    "students": [
      {
        "id": "01a2a70f-6b60-7f33-873b-e5756aa5fe27",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
        "guardianId": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
        "relation": "FATHER",
        "isPrimary": true,
        "student": {
          "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
        }
      }
    ]
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}/guardians/{guardianId}</code></summary>

Request: `PATCH /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/guardians/01a2a70f-6c8f-7f83-9a98-e8a8d1aac83a`

```json
{
  "occupation": "Teacher"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6c90-70c0-a7cf-1b7b7d42f54c",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "guardianId": "01a2a70f-6c8f-7f83-9a98-e8a8d1aac83a",
  "relation": "MOTHER",
  "isPrimary": false,
  "guardian": {
    "id": "01a2a70f-6c8f-7f83-9a98-e8a8d1aac83a",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "fullName": "Padma Reddy",
    "phone": "9000000011",
    "email": null,
    "occupation": "Teacher",
    "createdAt": "2026-12-24T07:58:55.631Z",
    "updatedAt": "2026-12-24T07:58:55.641Z"
  }
}
```

</details>

<details><summary><code>DELETE /api/v1/students/{id}/guardians/{guardianId}</code></summary>

Request: `DELETE /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/guardians/01a2a70f-6c8f-7f83-9a98-e8a8d1aac83a`

Response `200`:

```json
{
  "removed": true
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/enrolments</code></summary>

Request: `POST /api/v1/students/01a2a70f-7a96-7a73-badf-5491b0acb8bc/enrolments`

```json
{
  "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
  "rollNo": "40"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-7ab0-7601-b7ec-f954ba8815f5",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "studentId": "01a2a70f-7a96-7a73-badf-5491b0acb8bc",
  "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
  "rollNo": "40",
  "status": "ACTIVE",
  "enrolledOn": "2026-12-24T00:00:00.000Z",
  "endedOn": null,
  "reason": null,
  "createdAt": "2026-12-24T07:58:59.249Z",
  "updatedAt": "2026-12-24T07:58:59.249Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}/enrolments/{enrolmentId}</code></summary>

Request: `PATCH /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/enrolments/01a2a70f-6b5a-70d3-86db-e93ba5d0691a`

```json
{
  "rollNo": "101"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6b5a-70d3-86db-e93ba5d0691a",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
  "rollNo": "101",
  "status": "ACTIVE",
  "enrolledOn": "2026-06-10T00:00:00.000Z",
  "endedOn": null,
  "reason": "Admission",
  "createdAt": "2026-12-24T07:58:55.322Z",
  "updatedAt": "2026-12-24T07:58:55.660Z"
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/change-section</code></summary>

Request: `POST /api/v1/students/01a2a70f-6bb8-7110-9250-f747dfebb0ec/change-section`

```json
{
  "classId": "01a2a70e-737a-7e10-afb9-492dda031cc4",
  "effectiveOn": "2026-07-01",
  "reason": "Medium change",
  "rollNo": "30"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "admissionNo": "SVJC/26/0003",
  "admissionDate": "2026-06-10T00:00:00.000Z",
  "fullName": "Charan Naidu",
  "surname": "Naidu",
  "dateOfBirth": "2010-03-15T00:00:00.000Z",
  "gender": "MALE",
  "bloodGroup": "B+",
  "phone": "9000000003",
  "alternatePhone": null,
  "email": null,
  "address": "Plot 12, KPHB Colony, Hyderabad",
  "permanentAddress": null,
  "area": null,
  "aadhaar": null,
  "category": "BC_B",
  "subCaste": null,
  "residence": "DAY_SCHOLAR",
  "busFacility": false,
  "pickupPoint": null,
  "previousInstitution": null,
  "previousBoard": "SSC",
  "hallTicketNo": null,
  "previousPercentage": "92.5",
  "previousGrade": null,
  "admissionTestNo": null,
  "admissionTestMarks": null,
  "medicalCondition": null,
  "remarks": null,
  "topRanker": false,
  "learnerLevel": null,
  "importRunId": null,
  "importRow": null,
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:58:55.416Z",
  "updatedAt": "2026-12-24T07:58:55.416Z",
  "guardians": [
    {
      "id": "01a2a70f-6bbc-7151-ba1e-982cd8811f6b",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
      "guardianId": "01a2a70f-6bba-7f60-8922-4da5fd1e8fb4",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a70f-6bba-7f60-8922-4da5fd1e8fb4",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "fullName": "Venkat Naidu",
        "phone": "9000000003",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T07:58:55.418Z",
        "updatedAt": "2026-12-24T07:58:55.418Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a70f-6e4f-7ef3-9389-060ea5292e1f",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "classId": "01a2a70e-737a-7e10-afb9-492dda031cc4",
      "rollNo": "30",
      "status": "ACTIVE",
      "enrolledOn": "2026-07-01T00:00:00.000Z",
      "endedOn": null,
      "reason": "Medium change",
      "createdAt": "2026-12-24T07:58:56.079Z",
      "updatedAt": "2026-12-24T07:58:56.079Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    },
    {
      "id": "01a2a70f-6bb8-7110-9250-f76325461029",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "rollNo": null,
      "status": "MOVED",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-06-30T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-24T07:58:55.416Z",
      "updatedAt": "2026-12-24T07:58:56.078Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a70f-6bb8-7110-9250-f75291ddb1f7",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:55.416Z"
    }
  ],
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/change-branch</code></summary>

Request: `POST /api/v1/students/01a2a70f-6be4-7ac2-bd8e-0869cb05c2da/change-branch`

```json
{
  "branchId": "01a2a70e-66e4-7540-9d43-820028298b74",
  "classId": "01a2a70e-739b-7ee3-9ff6-a44164b86b9c",
  "effectiveOn": "2026-07-01",
  "reason": "Family moved to Ameerpet"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6be4-7ac2-bd8e-0869cb05c2da",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66e4-7540-9d43-820028298b74",
  "admissionNo": "SVJC/26/0004",
  "admissionDate": "2026-06-10T00:00:00.000Z",
  "fullName": "Divya Rao",
  "surname": "Rao",
  "dateOfBirth": "2010-03-15T00:00:00.000Z",
  "gender": "FEMALE",
  "bloodGroup": "B+",
  "phone": "9000000004",
  "alternatePhone": null,
  "email": null,
  "address": "Plot 12, KPHB Colony, Hyderabad",
  "permanentAddress": null,
  "area": null,
  "aadhaar": null,
  "category": "BC_B",
  "subCaste": null,
  "residence": "DAY_SCHOLAR",
  "busFacility": false,
  "pickupPoint": null,
  "previousInstitution": null,
  "previousBoard": "SSC",
  "hallTicketNo": null,
  "previousPercentage": "92.5",
  "previousGrade": null,
  "admissionTestNo": null,
  "admissionTestMarks": null,
  "medicalCondition": null,
  "remarks": null,
  "topRanker": false,
  "learnerLevel": null,
  "importRunId": null,
  "importRow": null,
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:58:55.460Z",
  "updatedAt": "2026-12-24T07:58:56.113Z",
  "guardians": [
    {
      "id": "01a2a70f-6be8-7e91-af0a-ba3297d5705b",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6be4-7ac2-bd8e-0869cb05c2da",
      "guardianId": "01a2a70f-6be6-7001-b8ab-03da77cb6841",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a70f-6be6-7001-b8ab-03da77cb6841",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "fullName": "Mohan Rao",
        "phone": "9000000004",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T07:58:55.462Z",
        "updatedAt": "2026-12-24T07:58:55.462Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a70f-6e70-76c3-bef1-becc862b65a5",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6be4-7ac2-bd8e-0869cb05c2da",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66e4-7540-9d43-820028298b74",
      "classId": "01a2a70e-739b-7ee3-9ff6-a44164b86b9c",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-07-01T00:00:00.000Z",
      "endedOn": null,
      "reason": "Family moved to Ameerpet",
      "createdAt": "2026-12-24T07:58:56.112Z",
      "updatedAt": "2026-12-24T07:58:56.112Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66e4-7540-9d43-820028298b74",
        "name": "Ameerpet Campus"
      },
      "section": "Junior (1st Year) › BiPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72fd-7170-84ea-554e999cf620",
          "name": "BiPC",
          "level": 2
        },
        {
          "id": "01a2a70e-72ff-7680-b4c5-00eb45b1839f",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    },
    {
      "id": "01a2a70f-6be4-7ac2-bd8e-088196140b8f",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6be4-7ac2-bd8e-0869cb05c2da",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "classId": "01a2a70e-737a-7e10-afb9-492dda031cc4",
      "rollNo": null,
      "status": "MOVED",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-06-30T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-24T07:58:55.460Z",
      "updatedAt": "2026-12-24T07:58:56.111Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a70f-6be4-7ac2-bd8e-08724a8de1ea",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6be4-7ac2-bd8e-0869cb05c2da",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:55.460Z"
    }
  ],
  "branch": {
    "id": "01a2a70e-66e4-7540-9d43-820028298b74",
    "name": "Ameerpet Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

<details><summary><code>GET /api/v1/students/imports</code></summary>

Request: `GET /api/v1/students/imports?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a70f-6cef-7333-a688-6ec775764522",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "number": 1,
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "sectionId": "01a2a70e-737a-7e10-afb9-492dda031cc4",
      "fileName": "section-b.csv",
      "totalRows": 2,
      "importedCount": 1,
      "excludedCount": 1,
      "importedBy": "01a2a70e-75f6-7050-ab29-3ba1358f47e2",
      "createdAt": "2026-12-24T07:58:55.728Z",
      "code": "IMP-0001",
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "branchName": "KPHB Campus",
      "academicYearName": "2026-27",
      "importedByName": "Naveen DTP"
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

</details>

<details><summary><code>GET /api/v1/document-types</code></summary>

Request: `GET /api/v1/document-types`

Response `200`:

```json
[
  {
    "id": "01a2a70f-6b24-7723-b4e6-dfaf03518376",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Passport photo",
    "isRequired": true,
    "visibleInPortal": false,
    "isActive": true,
    "createdAt": "2026-12-24T07:58:55.268Z",
    "updatedAt": "2026-12-24T07:58:55.280Z",
    "_count": {
      "documents": 0
    }
  },
  {
    "id": "01a2a70f-6b1e-7202-8eea-415fe7d5371f",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Transfer certificate",
    "isRequired": true,
    "visibleInPortal": true,
    "isActive": true,
    "createdAt": "2026-12-24T07:58:55.263Z",
    "updatedAt": "2026-12-24T07:58:55.263Z",
    "_count": {
      "documents": 0
    }
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/document-types/{id}</code></summary>

Request: `PATCH /api/v1/document-types/01a2a70f-6b24-7723-b4e6-dfaf03518376`

```json
{
  "isRequired": true
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6b24-7723-b4e6-dfaf03518376",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Passport photo",
  "isRequired": true,
  "visibleInPortal": false,
  "isActive": true,
  "createdAt": "2026-12-24T07:58:55.268Z",
  "updatedAt": "2026-12-24T07:58:55.280Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/document-types/{id}</code></summary>

Request: `DELETE /api/v1/document-types/01a2a70f-6b2a-77e3-b8e2-a883ffed0cd4`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}/documents</code></summary>

Request: `GET /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/documents`

Response `200`:

```json
{
  "documents": [
    {
      "id": "01a2a70f-6d44-7d13-b985-1c0c5c2c043e",
      "status": "UPLOADED",
      "note": null,
      "uploadedByName": "Lakshmi Prasad",
      "verifiedByName": null,
      "verifiedAt": null,
      "createdAt": "2026-12-24T07:58:55.812Z",
      "documentType": {
        "id": "01a2a70f-6b24-7723-b4e6-dfaf03518376",
        "name": "Passport photo",
        "visibleInPortal": false
      },
      "file": {
        "id": "01a2a70f-6d42-7501-82c9-cb014b284c3a",
        "originalName": "photo.png",
        "mimeType": "image/png",
        "sizeBytes": 70
      }
    },
    {
      "id": "01a2a70f-6d32-7231-88bf-7ba9e4c4f58f",
      "status": "UPLOADED",
      "note": null,
      "uploadedByName": "Lakshmi Prasad",
      "verifiedByName": null,
      "verifiedAt": null,
      "createdAt": "2026-12-24T07:58:55.795Z",
      "documentType": {
        "id": "01a2a70f-6b1e-7202-8eea-415fe7d5371f",
        "name": "Transfer certificate",
        "visibleInPortal": true
      },
      "file": {
        "id": "01a2a70f-6d2f-70e1-900b-373cf0f2b563",
        "originalName": "transfer-certificate.pdf",
        "mimeType": "application/pdf",
        "sizeBytes": 125
      }
    }
  ],
  "missing": []
}
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}/documents/{docId}</code></summary>

Request: `PATCH /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/documents/01a2a70f-6d32-7231-88bf-7ba9e4c4f58f`

```json
{
  "status": "VERIFIED",
  "note": "Original seen"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6d32-7231-88bf-7ba9e4c4f58f",
  "status": "VERIFIED",
  "note": "Original seen",
  "uploadedByName": "Lakshmi Prasad",
  "verifiedByName": "Lakshmi Prasad",
  "verifiedAt": "2026-12-24T07:58:55.827Z",
  "createdAt": "2026-12-24T07:58:55.795Z",
  "documentType": {
    "id": "01a2a70f-6b1e-7202-8eea-415fe7d5371f",
    "name": "Transfer certificate",
    "visibleInPortal": true
  },
  "file": {
    "id": "01a2a70f-6d2f-70e1-900b-373cf0f2b563",
    "originalName": "transfer-certificate.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 125
  }
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}/documents/{docId}/file</code></summary>

Request: `GET /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/documents/01a2a70f-6d32-7231-88bf-7ba9e4c4f58f/file`

Response `200`:

A file: `application/pdf`, 125 bytes, `attachment; filename*=UTF-8''transfer-certificate.pdf`.

</details>

<details><summary><code>DELETE /api/v1/students/{id}/documents/{docId}</code></summary>

Request: `DELETE /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/documents/01a2a70f-6d44-7d13-b985-1c0c5c2c043e`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

## 6. Mark daily attendance

**Faculty, branch admin.** Set the rules once, open a section’s register, save the marks, then read the day’s summary and the reports. A past day is a correction and needs a reason.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `PUT` | `/api/v1/attendance/settings` | Change attendance settings (organization or one branch) | Permission `attendance.policy.update` |
| 2 | `GET` | `/api/v1/attendance/roster` | Students of a section with their marks for a day | Permission `attendance.record.view` |
| 3 | `POST` | `/api/v1/attendance/markings` | Mark a section's attendance | Permission `attendance.record.mark` |
| 4 | `POST` | `/api/v1/attendance/markings/bulk` | Mark several sections with one status | Permission `attendance.record.mark` |
| 5 | `GET` | `/api/v1/attendance/daily-summary` | A branch's attendance for a day, per section | Permission `attendance.record.view` |
| 6 | `GET` | `/api/v1/attendance/reports/{kind}` | A report (daily, monthly register, percentages, class summary, staff, defaulters) as JSON, CSV, Excel or PDF | Permission `attendance.report.view` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/attendance/dashboard` | Attendance dashboard for the user's role | Any staff user of the organization |
| `GET` | `/api/v1/attendance/history` | Every version of a student's mark for a day | Permission `attendance.record.view` |
| `GET` | `/api/v1/attendance/section-report` | A section's attendance over a date range | Permission `attendance.report.view` |
| `GET` | `/api/v1/students/{id}/attendance` | A student's attendance over a date range | Permission `attendance.record.view` |
| `GET` | `/api/v1/attendance/settings` | Attendance settings (organization or one branch) | Any staff user of the organization |
| `PUT` | `/api/v1/organization/attendance-settings` | Time zone and correction window (older screen) | Permission `attendance.policy.update` |
| `GET` | `/api/v1/attendance/periods` | List a branch's periods | Any staff user of the organization |
| `POST` | `/api/v1/attendance/periods` | Add a period | Permission `attendance.calendar.update` |
| `PATCH` | `/api/v1/attendance/periods/{id}` | Edit a period | Permission `attendance.calendar.update` |
| `DELETE` | `/api/v1/attendance/periods/{id}` | Delete a period | Permission `attendance.calendar.update` |
| `GET` | `/api/v1/attendance/calendar` | Working days of a branch over a date range | Any staff user of the organization |
| `PUT` | `/api/v1/attendance/working-days` | Make a day working or off at a branch | Permission `attendance.calendar.update` |
| `DELETE` | `/api/v1/attendance/working-days/{id}` | Remove a working-day exception | Permission `attendance.calendar.update` |
| `POST` | `/api/v1/attendance/imports` | Import attendance from a CSV (check first with dryRun) | Permission `attendance.record.import` |
| `GET` | `/api/v1/attendance/imports` | List attendance imports (ATT-0001 …) | Permission `attendance.record.import` |
| `GET` | `/api/v1/attendance/imports/{id}` | One attendance import with its excluded rows | Permission `attendance.record.import` |
| `POST` | `/api/v1/attendance/alerts/run` | Check attendance and raise alerts now | Permission `attendance.alert.update` |
| `GET` | `/api/v1/attendance/alerts` | Low-attendance alerts | Permission `attendance.alert.view` |

<details><summary><code>PUT /api/v1/attendance/settings</code></summary>

Request: `PUT /api/v1/attendance/settings`

```json
{
  "markingMode": "DAILY",
  "lockDays": 3,
  "threshold": 75,
  "alertChannels": [
    "APP",
    "SMS"
  ],
  "mergeRule": "MANUAL_WINS"
}
```

Response `200`:

```json
{
  "markingMode": "DAILY",
  "weeklyOffDays": [
    0
  ],
  "lockDays": 3,
  "threshold": 75,
  "alertChannels": [
    "APP",
    "SMS"
  ],
  "mergeRule": "MANUAL_WINS",
  "timeZone": "Asia/Kolkata"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/roster</code></summary>

Request: `GET /api/v1/attendance/roster?classId=01a2a70e-736a-7fa2-9cb1-ef0c564ad105&date=2026-12-23`

Response `200`:

```json
{
  "date": "2026-12-23",
  "today": "2026-12-24",
  "period": 0,
  "markingMode": "DAILY",
  "periods": [
    {
      "id": "01a2a70f-6f67-7083-a02d-d34dd9fa8014",
      "number": 1,
      "name": "Period 1 (Assembly)",
      "startsAt": "09:00",
      "endsAt": "09:55"
    },
    {
      "id": "01a2a70f-6f74-7302-ae86-2b7041e3bb70",
      "number": 2,
      "name": "Period 2",
      "startsAt": "09:50",
      "endsAt": "10:40"
    }
  ],
  "lockDays": 3,
  "locked": false,
  "section": {
    "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
    "name": "A",
    "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
  },
  "academicYear": {
    "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
    "name": "2026-27"
  },
  "workingDay": true,
  "reason": null,
  "marked": false,
  "lastMarkedBy": null,
  "blocked": null,
  "students": [
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "fullName": "Bhavya Sharma",
      "admissionNo": "SVJC/26/0002",
      "rollNo": null,
      "status": null,
      "remark": null,
      "source": null,
      "recordId": null,
      "inTime": null,
      "corrected": false,
      "onLeave": false,
      "markedIn": null
    },
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "fullName": "Aarav Reddy",
      "admissionNo": "SVJC/26/0001",
      "rollNo": "101",
      "status": null,
      "remark": null,
      "source": null,
      "recordId": null,
      "inTime": null,
      "corrected": false,
      "onLeave": false,
      "markedIn": null
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/attendance/markings</code></summary>

Request: `POST /api/v1/attendance/markings`

```json
{
  "classId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
  "date": "2026-12-23",
  "entries": [
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "status": "PRESENT"
    },
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "status": "ABSENT"
    }
  ]
}
```

Response `200`:

```json
{
  "marked": 2,
  "changed": 0
}
```

</details>

<details><summary><code>POST /api/v1/attendance/markings/bulk</code></summary>

Request: `POST /api/v1/attendance/markings/bulk`

```json
{
  "date": "2026-12-23",
  "classIds": [
    "01a2a70e-737a-7e10-afb9-492dda031cc4",
    "01a2a70e-738b-7631-8108-c74410c4487f"
  ],
  "status": "PRESENT"
}
```

Response `200`:

```json
{
  "marked": 2,
  "sections": [
    {
      "classId": "01a2a70e-737a-7e10-afb9-492dda031cc4",
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "marked": 2
    },
    {
      "classId": "01a2a70e-738b-7631-8108-c74410c4487f",
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "marked": 0
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/daily-summary</code></summary>

Request: `GET /api/v1/attendance/daily-summary?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f&date=2026-12-23`

Response `200`:

```json
{
  "date": "2026-12-23",
  "today": "2026-12-24",
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus"
  },
  "markingMode": "DAILY",
  "periods": 2,
  "academicYear": {
    "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
    "name": "2026-27"
  },
  "workingDay": true,
  "reason": null,
  "sections": [
    {
      "section": {
        "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
        "name": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "students": 2,
      "marked": true,
      "periodsMarked": 0,
      "counts": {
        "PRESENT": 1,
        "ABSENT": 1,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0
      }
    },
    {
      "section": {
        "id": "01a2a70e-737a-7e10-afb9-492dda031cc4",
        "name": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)"
      },
      "students": 2,
      "marked": true,
      "periodsMarked": 0,
      "counts": {
        "PRESENT": 2,
        "ABSENT": 0,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0
      }
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/reports/{kind}</code></summary>

Request: `GET /api/v1/attendance/reports/daily?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f&date=2026-12-23`

Response `200`:

```json
{
  "title": "Daily attendance",
  "subtitle": "KPHB Campus · 23 Dec 2026",
  "columns": [
    {
      "key": "section",
      "label": "Section"
    },
    {
      "key": "students",
      "label": "Students"
    },
    {
      "key": "marked",
      "label": "Marked"
    }
  ],
  "rows": [
    {
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "students": 2,
      "marked": "Yes",
      "present": 1,
      "absent": 1,
      "late": 0,
      "halfDay": 0,
      "leave": 0,
      "percentage": 50
    },
    {
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "students": 2,
      "marked": "Yes",
      "present": 2,
      "absent": 0,
      "late": 0,
      "halfDay": 0,
      "leave": 0,
      "percentage": 100
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/dashboard</code></summary>

Request: `GET /api/v1/attendance/dashboard`

Response `200`:

```json
{
  "enabled": true,
  "today": "2026-12-24",
  "threshold": 75,
  "students": {
    "branches": [
      {
        "branchId": "01a2a70e-66e4-7540-9d43-820028298b74",
        "name": "Ameerpet Campus",
        "workingDay": true,
        "reason": null,
        "students": 2,
        "sections": 1,
        "sectionsMarked": 0,
        "counts": {
          "PRESENT": 0,
          "ABSENT": 0,
          "LATE": 0,
          "HALF_DAY": 0,
          "ON_LEAVE": 0
        },
        "percentage": null
      },
      {
        "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus",
        "workingDay": true,
        "reason": null,
        "students": 4,
        "sections": 2,
        "sectionsMarked": 1,
        "counts": {
          "PRESENT": 2,
          "ABSENT": 0,
          "LATE": 0,
          "HALF_DAY": 0,
          "ON_LEAVE": 0
        },
        "percentage": 100
      }
    ],
    "total": {
      "students": 6,
      "sections": 3,
      "sectionsMarked": 1,
      "counts": {
        "PRESENT": 2,
        "ABSENT": 0,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0
      },
      "percentage": 100
    }
  },
  "trend": [
    {
      "date": "2026-12-21",
      "percentage": 50
    },
    {
      "date": "2026-12-23",
      "percentage": 75
    },
    {
      "date": "2026-12-24",
      "percentage": 100
    }
  ],
  "staff": [
    {
      "branchId": "01a2a70e-66e4-7540-9d43-820028298b74",
      "name": "Ameerpet Campus",
      "staff": 1,
      "counts": {
        "PRESENT": 0,
        "ABSENT": 0,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0
      },
      "notMarked": 1
    },
    {
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "name": "KPHB Campus",
      "staff": 4,
      "counts": {
        "PRESENT": 0,
        "ABSENT": 0,
        "LATE": 0,
        "HALF_DAY": 1,
        "ON_LEAVE": 0
      },
      "notMarked": 3
    }
  ],
  "me": {
    "status": null,
    "checkIn": null,
    "checkOut": null
  },
  "pendingLeave": 0,
  "defaulters": 2,
  "devices": {
    "total": 2,
    "online": 2,
    "unmappedPunches": 1
  }
}
```

</details>

<details><summary><code>GET /api/v1/attendance/history</code></summary>

Request: `GET /api/v1/attendance/history?studentId=01a2a70f-6b88-7523-8927-17264589e8c9&date=2026-12-23`

Response `200`:

```json
{
  "student": {
    "id": "01a2a70f-6b88-7523-8927-17264589e8c9",
    "fullName": "Bhavya Sharma",
    "admissionNo": "SVJC/26/0002"
  },
  "date": "2026-12-23",
  "period": 0,
  "versions": [
    {
      "id": "01a2a70f-7077-78e3-8a41-ff62ea934a9e",
      "status": "PRESENT",
      "remark": null,
      "source": "MANUAL",
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "current": true,
      "reason": null,
      "inTime": null,
      "outTime": null,
      "by": "Jaya Sri K.",
      "at": "2026-12-24T07:58:56.631Z"
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/section-report</code></summary>

Request: `GET /api/v1/attendance/section-report?classId=01a2a70e-736a-7fa2-9cb1-ef0c564ad105&from=2026-12-01&to=2026-12-24`

Response `200`:

```json
{
  "section": {
    "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
    "name": "Junior (1st Year) › MPC › Regular (IPE) › A"
  },
  "from": "2026-12-01",
  "to": "2026-12-24",
  "threshold": 80,
  "workingDays": 21,
  "markedDays": 2,
  "unmarkedDays": 19,
  "students": [
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "fullName": "Bhavya Sharma",
      "admissionNo": "SVJC/26/0002",
      "rollNo": null,
      "counts": {
        "PRESENT": 2,
        "ABSENT": 0,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0
      },
      "percentage": 100
    },
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "fullName": "Aarav Reddy",
      "admissionNo": "SVJC/26/0001",
      "rollNo": "101",
      "counts": {
        "PRESENT": 1,
        "ABSENT": 1,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0
      },
      "percentage": 50
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}/attendance</code></summary>

Request: `GET /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/attendance?from=2026-12-01&to=2026-12-24`

Response `200`:

```json
{
  "from": "2026-12-01",
  "to": "2026-12-24",
  "counts": {
    "PRESENT": 1,
    "ABSENT": 1,
    "LATE": 0,
    "HALF_DAY": 0,
    "ON_LEAVE": 0
  },
  "percentage": 50,
  "days": [
    {
      "date": "2026-12-24",
      "status": "PRESENT",
      "remark": null,
      "source": "MANUAL",
      "corrected": false,
      "correctionReason": null
    },
    {
      "date": "2026-12-23",
      "status": "ABSENT",
      "remark": null,
      "source": "MANUAL",
      "corrected": false,
      "correctionReason": null
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/settings</code></summary>

Request: `GET /api/v1/attendance/settings`

Response `200`:

```json
{
  "branchId": null,
  "today": "2026-12-24",
  "own": {
    "markingMode": null,
    "weeklyOffDays": null,
    "lockDays": 3,
    "threshold": null,
    "alertChannels": null,
    "mergeRule": null
  },
  "effective": {
    "markingMode": "DAILY",
    "weeklyOffDays": [
      0
    ],
    "lockDays": 3,
    "threshold": 75,
    "alertChannels": [
      "APP"
    ],
    "mergeRule": "MANUAL_WINS",
    "timeZone": "Asia/Kolkata"
  }
}
```

</details>

<details><summary><code>PUT /api/v1/organization/attendance-settings</code></summary>

Request: `PUT /api/v1/organization/attendance-settings`

```json
{
  "timeZone": "Asia/Kolkata",
  "correctionDays": 3
}
```

Response `200`:

```json
{
  "markingMode": "DAILY",
  "weeklyOffDays": [
    0
  ],
  "lockDays": 3,
  "threshold": 75,
  "alertChannels": [
    "APP"
  ],
  "mergeRule": "MANUAL_WINS",
  "timeZone": "Asia/Kolkata"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/periods</code></summary>

Request: `GET /api/v1/attendance/periods?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
[
  {
    "id": "01a2a70f-6f67-7083-a02d-d34dd9fa8014",
    "number": 1,
    "name": "Period 1 (Assembly)",
    "startsAt": "09:00",
    "endsAt": "09:55"
  },
  {
    "id": "01a2a70f-6f74-7302-ae86-2b7041e3bb70",
    "number": 2,
    "name": "Period 2",
    "startsAt": "09:50",
    "endsAt": "10:40"
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/periods</code></summary>

Request: `POST /api/v1/attendance/periods`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "number": 1,
  "name": "Period 1",
  "startsAt": "09:00",
  "endsAt": "09:50"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-6f67-7083-a02d-d34dd9fa8014",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "number": 1,
  "name": "Period 1",
  "startsAt": "09:00",
  "endsAt": "09:50",
  "createdAt": "2026-12-24T07:58:56.360Z",
  "updatedAt": "2026-12-24T07:58:56.360Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/attendance/periods/{id}</code></summary>

Request: `PATCH /api/v1/attendance/periods/01a2a70f-6f67-7083-a02d-d34dd9fa8014`

```json
{
  "number": 1,
  "name": "Period 1 (Assembly)",
  "startsAt": "09:00",
  "endsAt": "09:55"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6f67-7083-a02d-d34dd9fa8014",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "number": 1,
  "name": "Period 1 (Assembly)",
  "startsAt": "09:00",
  "endsAt": "09:55",
  "createdAt": "2026-12-24T07:58:56.360Z",
  "updatedAt": "2026-12-24T07:58:56.393Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/periods/{id}</code></summary>

Request: `DELETE /api/v1/attendance/periods/01a2a70f-6f82-7720-97a7-026bfe624059`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/attendance/calendar</code></summary>

Request: `GET /api/v1/attendance/calendar?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f&from=2026-12-01&to=2026-12-31`

Response `200`:

```json
{
  "days": [
    {
      "date": "2026-12-01",
      "working": true,
      "reason": null
    },
    {
      "date": "2026-12-02",
      "working": true,
      "reason": null
    },
    {
      "date": "2026-12-03",
      "working": true,
      "reason": null
    }
  ],
  "exceptions": [
    {
      "id": "01a2a70f-6fa1-7d02-b147-539e14db90c1",
      "date": "2026-12-27",
      "working": true,
      "note": "Make-up day for the rain"
    }
  ]
}
```

</details>

<details><summary><code>PUT /api/v1/attendance/working-days</code></summary>

Request: `PUT /api/v1/attendance/working-days`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "date": "2026-12-27",
  "working": true,
  "note": "Make-up day for the rain"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6fa1-7d02-b147-539e14db90c1",
  "date": "2026-12-27",
  "working": true,
  "note": "Make-up day for the rain"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/working-days/{id}</code></summary>

Request: `DELETE /api/v1/attendance/working-days/01a2a70f-6fab-7c62-a991-0df9b11a744f`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/attendance/imports</code></summary>

Request: `POST /api/v1/attendance/imports`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "fileName": "register.csv",
  "dryRun": false,
  "rows": [
    {
      "admissionNo": "SVJC/26/0001",
      "date": "2026-12-21",
      "status": "P"
    },
    {
      "admissionNo": "SVJC/26/0002",
      "date": "2026-12-21",
      "status": "A"
    },
    {
      "admissionNo": "NOPE-1",
      "date": "2026-12-21",
      "status": "P"
    }
  ]
}
```

Response `200`:

```json
{
  "dryRun": false,
  "id": "01a2a70f-7301-7152-934b-069d0c04c77d",
  "code": "ATT-0001",
  "total": 3,
  "saved": 2,
  "excluded": [
    {
      "row": 4,
      "admissionNo": "NOPE-1",
      "date": "2026-12-21",
      "problem": "No student with this admission number at this branch"
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/imports</code></summary>

Request: `GET /api/v1/attendance/imports?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
[
  {
    "id": "01a2a70f-7301-7152-934b-069d0c04c77d",
    "code": "ATT-0001",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "fileName": "register.csv",
    "rowsTotal": 3,
    "rowsSaved": 2,
    "excludedCount": 1,
    "createdByName": "Lakshmi Prasad",
    "createdAt": "2026-12-24T07:58:57.282Z"
  }
]
```

</details>

<details><summary><code>GET /api/v1/attendance/imports/{id}</code></summary>

Request: `GET /api/v1/attendance/imports/01a2a70f-7301-7152-934b-069d0c04c77d`

Response `200`:

```json
{
  "id": "01a2a70f-7301-7152-934b-069d0c04c77d",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "number": 1,
  "fileName": "register.csv",
  "rowsTotal": 3,
  "rowsSaved": 2,
  "excluded": [
    {
      "row": 4,
      "date": "2026-12-21",
      "problem": "No student with this admission number at this branch",
      "admissionNo": "NOPE-1"
    }
  ],
  "createdBy": "01a2a70e-66be-7872-bb69-39d52f461142",
  "createdByName": "Lakshmi Prasad",
  "createdAt": "2026-12-24T07:58:57.282Z",
  "code": "ATT-0001"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/alerts/run</code></summary>

Request: `POST /api/v1/attendance/alerts/run?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
{
  "alerts": 0
}
```

</details>

<details><summary><code>GET /api/v1/attendance/alerts</code></summary>

Request: `GET /api/v1/attendance/alerts?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
[]
```

</details>

## 7. Staff check-in and leave

**Staff, branch admin.** Staff check in and out themselves and ask for leave; the branch admin sees the day’s staff register and approves or rejects the requests.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/attendance/staff/check-in` | Check in (staff) | Permission `attendance.staff.self` |
| 2 | `POST` | `/api/v1/attendance/staff/check-out` | Check out (staff) | Permission `attendance.staff.self` |
| 3 | `GET` | `/api/v1/attendance/staff/me` | My own attendance (staff) | Permission `attendance.staff.self` |
| 4 | `GET` | `/api/v1/attendance/staff` | Staff register of a branch for a day | Permission `attendance.staff.view` |
| 5 | `POST` | `/api/v1/attendance/leave-requests` | Request leave (staff, or for a student) | Permission `attendance.leave.request` |
| 6 | `GET` | `/api/v1/attendance/leave-requests` | List leave requests | Any staff user of the organization |
| 7 | `POST` | `/api/v1/attendance/leave-requests/{id}/approve` | Approve a leave request | Permission `attendance.leave.approve` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `POST` | `/api/v1/attendance/leave-requests/{id}/reject` | Reject a leave request | Permission `attendance.leave.approve` |
| `POST` | `/api/v1/attendance/leave-requests/{id}/cancel` | Cancel your own leave request | Any staff user of the organization |
| `POST` | `/api/v1/attendance/staff/markings` | Mark staff attendance | Permission `attendance.staff.mark` |
| `GET` | `/api/v1/attendance/shifts` | List a branch's shifts | Any staff user of the organization |
| `POST` | `/api/v1/attendance/shifts` | Add a shift | Permission `attendance.calendar.update` |
| `PATCH` | `/api/v1/attendance/shifts/{id}` | Edit a shift | Permission `attendance.calendar.update` |
| `DELETE` | `/api/v1/attendance/shifts/{id}` | Delete a shift | Permission `attendance.calendar.update` |

<details><summary><code>POST /api/v1/attendance/staff/check-in</code></summary>

Request: `POST /api/v1/attendance/staff/check-in`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
}
```

Response `200`:

```json
{
  "status": "HALF_DAY",
  "checkIn": "2026-12-24T07:58:56.818Z",
  "note": "Arrived 283 min late"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/staff/check-out</code></summary>

Request: `POST /api/v1/attendance/staff/check-out`

Response `200`:

```json
{
  "status": "HALF_DAY",
  "checkIn": "2026-12-24T07:58:56.818Z",
  "checkOut": "2026-12-24T07:58:56.832Z",
  "note": "Arrived 283 min late; Left 212 min early; Worked 0 min"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/staff/me</code></summary>

Request: `GET /api/v1/attendance/staff/me`

Response `200`:

```json
{
  "today": "2026-12-24",
  "branches": [
    {
      "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "name": "KPHB Campus"
    }
  ],
  "record": {
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "status": "HALF_DAY",
    "checkIn": "2026-12-24T07:58:56.818Z",
    "checkOut": "2026-12-24T07:58:56.832Z",
    "remark": "Arrived 283 min late; Left 212 min early; Worked 0 min",
    "source": "MANUAL"
  }
}
```

</details>

<details><summary><code>GET /api/v1/attendance/staff</code></summary>

Request: `GET /api/v1/attendance/staff?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f&date=2026-12-23`

Response `200`:

```json
{
  "date": "2026-12-23",
  "today": "2026-12-24",
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus"
  },
  "workingDay": true,
  "reason": null,
  "locked": false,
  "staff": [
    {
      "userId": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
      "name": "Jaya Sri K.",
      "roles": [
        "Junior faculty"
      ],
      "status": "PRESENT",
      "checkIn": "08:50",
      "checkOut": "17:05",
      "remark": null,
      "source": "MANUAL",
      "corrected": false
    },
    {
      "userId": "01a2a70e-75f6-7050-ab29-3ba1358f47e2",
      "name": "Naveen DTP",
      "roles": [
        "DTP operator"
      ],
      "status": "ABSENT",
      "checkIn": null,
      "checkOut": null,
      "remark": "No information",
      "source": "MANUAL",
      "corrected": false
    },
    {
      "userId": "01a2a70e-74f9-7b42-b034-86eab5777055",
      "name": "Ravi Kumar",
      "roles": [
        "Branch admin"
      ],
      "status": null,
      "checkIn": null,
      "checkOut": null,
      "remark": null,
      "source": null,
      "corrected": false
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests</code></summary>

Request: `POST /api/v1/attendance/leave-requests`

```json
{
  "person": "STAFF",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "fromDate": "2027-01-07",
  "toDate": "2027-01-08",
  "reason": "Sister’s wedding"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-7192-7782-9834-7ada2c5d171c",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
  "personName": "Jaya Sri K.",
  "fromDate": "2027-01-07",
  "toDate": "2027-01-08",
  "halfDay": false,
  "reason": "Sister’s wedding",
  "status": "PENDING",
  "requestedByName": "Jaya Sri K.",
  "decidedByName": null,
  "decidedAt": null,
  "decisionNote": null,
  "createdAt": "2026-12-24T07:58:56.915Z"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/leave-requests</code></summary>

Request: `GET /api/v1/attendance/leave-requests?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
[
  {
    "id": "01a2a70f-7192-7782-9834-7ada2c5d171c",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
    "personName": "Jaya Sri K.",
    "fromDate": "2027-01-07",
    "toDate": "2027-01-08",
    "halfDay": false,
    "reason": "Sister’s wedding",
    "status": "APPROVED",
    "requestedByName": "Jaya Sri K.",
    "decidedByName": "Ravi Kumar",
    "decidedAt": "2026-12-24T07:58:56.964Z",
    "decisionNote": "Approved. Arrange a substitute.",
    "createdAt": "2026-12-24T07:58:56.915Z",
    "canDecide": false,
    "canCancel": false
  },
  {
    "id": "01a2a70f-71a6-7701-8647-0be29b12de3a",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "person": "STUDENT",
    "studentId": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
    "userId": null,
    "personName": "Charan Naidu",
    "fromDate": "2026-12-31",
    "toDate": "2026-12-31",
    "halfDay": true,
    "reason": "Doctor’s appointment",
    "status": "REJECTED",
    "requestedByName": "Lakshmi Prasad",
    "decidedByName": "Ravi Kumar",
    "decidedAt": "2026-12-24T07:58:56.971Z",
    "decisionNote": "Exam that day",
    "createdAt": "2026-12-24T07:58:56.935Z",
    "canDecide": false,
    "canCancel": false
  },
  {
    "id": "01a2a70f-71b8-76a0-88dc-f47b9cf585c7",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
    "personName": "Jaya Sri K.",
    "fromDate": "2027-01-11",
    "toDate": "2027-01-11",
    "halfDay": false,
    "reason": "Personal",
    "status": "CANCELLED",
    "requestedByName": "Jaya Sri K.",
    "decidedByName": null,
    "decidedAt": null,
    "decisionNote": null,
    "createdAt": "2026-12-24T07:58:56.953Z",
    "canDecide": false,
    "canCancel": false
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/approve</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a2a70f-7192-7782-9834-7ada2c5d171c/approve`

```json
{
  "note": "Approved. Arrange a substitute."
}
```

Response `200`:

```json
{
  "id": "01a2a70f-7192-7782-9834-7ada2c5d171c",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
  "personName": "Jaya Sri K.",
  "fromDate": "2027-01-07",
  "toDate": "2027-01-08",
  "halfDay": false,
  "reason": "Sister’s wedding",
  "status": "APPROVED",
  "requestedByName": "Jaya Sri K.",
  "decidedByName": "Ravi Kumar",
  "decidedAt": "2026-12-24T07:58:56.964Z",
  "decisionNote": "Approved. Arrange a substitute.",
  "createdAt": "2026-12-24T07:58:56.915Z",
  "daysMarked": 0
}
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/reject</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a2a70f-71a6-7701-8647-0be29b12de3a/reject`

```json
{
  "note": "Exam that day"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-71a6-7701-8647-0be29b12de3a",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "person": "STUDENT",
  "studentId": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
  "userId": null,
  "personName": "Charan Naidu",
  "fromDate": "2026-12-31",
  "toDate": "2026-12-31",
  "halfDay": true,
  "reason": "Doctor’s appointment",
  "status": "REJECTED",
  "requestedByName": "Lakshmi Prasad",
  "decidedByName": "Ravi Kumar",
  "decidedAt": "2026-12-24T07:58:56.971Z",
  "decisionNote": "Exam that day",
  "createdAt": "2026-12-24T07:58:56.935Z"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/cancel</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a2a70f-71b8-76a0-88dc-f47b9cf585c7/cancel`

Response `200`:

```json
{
  "id": "01a2a70f-71b8-76a0-88dc-f47b9cf585c7",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
  "personName": "Jaya Sri K.",
  "fromDate": "2027-01-11",
  "toDate": "2027-01-11",
  "halfDay": false,
  "reason": "Personal",
  "status": "CANCELLED",
  "requestedByName": "Jaya Sri K.",
  "decidedByName": null,
  "decidedAt": null,
  "decisionNote": null,
  "createdAt": "2026-12-24T07:58:56.953Z"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/staff/markings</code></summary>

Request: `POST /api/v1/attendance/staff/markings`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "date": "2026-12-23",
  "entries": [
    {
      "userId": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
      "status": "PRESENT",
      "checkIn": "08:50",
      "checkOut": "17:05"
    },
    {
      "userId": "01a2a70e-75f6-7050-ab29-3ba1358f47e2",
      "status": "ABSENT",
      "remark": "No information"
    }
  ]
}
```

Response `200`:

```json
{
  "marked": 2,
  "changed": 0
}
```

</details>

<details><summary><code>GET /api/v1/attendance/shifts</code></summary>

Request: `GET /api/v1/attendance/shifts?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
[
  {
    "id": "01a2a70f-6fd2-7163-b5d0-a83515683db6",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "Day scholars",
    "appliesTo": "STUDENT",
    "startsAt": "09:00",
    "endsAt": "16:30",
    "graceMinutes": 15,
    "halfDayAfterMinutes": 120,
    "earlyLeaveMinutes": 15,
    "minFullDayMinutes": 300,
    "isDefault": true,
    "classIds": [],
    "userIds": [],
    "createdAt": "2026-12-24T07:58:56.467Z",
    "updatedAt": "2026-12-24T07:58:56.513Z"
  },
  {
    "id": "01a2a70f-6fe5-70b0-88c3-5f49368182a0",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "Staff",
    "appliesTo": "STAFF",
    "startsAt": "08:45",
    "endsAt": "17:00",
    "graceMinutes": 10,
    "halfDayAfterMinutes": 120,
    "earlyLeaveMinutes": 15,
    "minFullDayMinutes": 360,
    "isDefault": true,
    "classIds": [],
    "userIds": [],
    "createdAt": "2026-12-24T07:58:56.485Z",
    "updatedAt": "2026-12-24T07:58:56.485Z"
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/shifts</code></summary>

Request: `POST /api/v1/attendance/shifts`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "name": "Day scholars",
  "appliesTo": "STUDENT",
  "startsAt": "09:00",
  "endsAt": "16:30",
  "graceMinutes": 10,
  "halfDayAfterMinutes": 120,
  "earlyLeaveMinutes": 15,
  "minFullDayMinutes": 300,
  "isDefault": true
}
```

Response `201`:

```json
{
  "id": "01a2a70f-6fd2-7163-b5d0-a83515683db6",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "name": "Day scholars",
  "appliesTo": "STUDENT",
  "startsAt": "09:00",
  "endsAt": "16:30",
  "graceMinutes": 10,
  "halfDayAfterMinutes": 120,
  "earlyLeaveMinutes": 15,
  "minFullDayMinutes": 300,
  "isDefault": true,
  "classIds": [],
  "userIds": [],
  "createdAt": "2026-12-24T07:58:56.467Z",
  "updatedAt": "2026-12-24T07:58:56.467Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/attendance/shifts/{id}</code></summary>

Request: `PATCH /api/v1/attendance/shifts/01a2a70f-6fd2-7163-b5d0-a83515683db6`

```json
{
  "name": "Day scholars",
  "appliesTo": "STUDENT",
  "startsAt": "09:00",
  "endsAt": "16:30",
  "graceMinutes": 15,
  "halfDayAfterMinutes": 120,
  "earlyLeaveMinutes": 15,
  "minFullDayMinutes": 300,
  "isDefault": true
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6fd2-7163-b5d0-a83515683db6",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "name": "Day scholars",
  "appliesTo": "STUDENT",
  "startsAt": "09:00",
  "endsAt": "16:30",
  "graceMinutes": 15,
  "halfDayAfterMinutes": 120,
  "earlyLeaveMinutes": 15,
  "minFullDayMinutes": 300,
  "isDefault": true,
  "classIds": [],
  "userIds": [],
  "createdAt": "2026-12-24T07:58:56.467Z",
  "updatedAt": "2026-12-24T07:58:56.513Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/shifts/{id}</code></summary>

Request: `DELETE /api/v1/attendance/shifts/01a2a70f-7013-7b41-b2e0-08bd5302f681`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

## 8. Connect a biometric device

**Branch admin, the device.** Register the device at a branch, map each device user to a student or staff member, then punches arrive by themselves and become attendance.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/attendance/devices` | Register a biometric device (its key is shown once) | Permission `attendance.device.create` |
| 2 | `POST` | `/api/v1/attendance/device-users` | Map a device user id to a student or staff member | Permission `attendance.device.update` |
| 3 | `POST` | `/api/v1/attendance/device-api/punches` | Biometric device (JSON): send punches | Anyone (no login) |
| 4 | `GET` | `/api/v1/attendance/punches` | List punches (e.g. the unmapped ones) | Permission `attendance.device.view` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/attendance/devices` | List biometric devices | Permission `attendance.device.view` |
| `PATCH` | `/api/v1/attendance/devices/{id}` | Edit a device | Permission `attendance.device.update` |
| `POST` | `/api/v1/attendance/devices/{id}/new-key` | Issue a new device key (the old one stops) | Permission `attendance.device.update` |
| `DELETE` | `/api/v1/attendance/devices/{id}` | Delete a device | Permission `attendance.device.delete` |
| `GET` | `/api/v1/attendance/device-users` | List device user ids mapped to people | Permission `attendance.device.view` |
| `DELETE` | `/api/v1/attendance/device-users/{id}` | Remove a mapping | Permission `attendance.device.update` |
| `GET` | `/iclock/cdata` | Biometric device (ZKTeco / eSSL iclock): handshake | Anyone (no login) |
| `POST` | `/iclock/cdata` | Biometric device (iclock): upload attendance logs | Anyone (no login) |
| `GET` | `/iclock/getrequest` | Biometric device (iclock): ask for commands | Anyone (no login) |
| `POST` | `/iclock/devicecmd` | Biometric device (iclock): report a command's result | Anyone (no login) |

<details><summary><code>POST /api/v1/attendance/devices</code></summary>

Request: `POST /api/v1/attendance/devices`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "name": "Main gate",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-71e2-79b2-a9e5-85e8bfb4435b",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "name": "Main gate",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT",
  "protocol": "JSON",
  "isActive": true,
  "lastSeenAt": null,
  "createdAt": "2026-12-24T07:58:56.994Z",
  "updatedAt": "2026-12-24T07:58:56.994Z",
  "deviceKey": "01a2a70f-71e2-79b2-a9e5-85e8bfb4435b.pr9XULyFDXmZMca_acCrMkVuUJoIumgN"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/device-users</code></summary>

Request: `POST /api/v1/attendance/device-users`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "deviceUserId": "1001",
  "person": "STUDENT",
  "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-721c-7cd0-926c-ad10a6911fd4",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "deviceUserId": "1001",
  "person": "STUDENT",
  "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "userId": null,
  "personName": "Aarav Reddy",
  "createdAt": "2026-12-24T07:58:57.052Z",
  "punchesProcessed": 1
}
```

</details>

<details><summary><code>POST /api/v1/attendance/device-api/punches</code></summary>

Request: `POST /api/v1/attendance/device-api/punches`

```json
{
  "punches": [
    {
      "deviceUserId": "1001",
      "punchedAt": "2026-12-24T09:04:00+05:30"
    },
    {
      "deviceUserId": "1002",
      "punchedAt": "2026-12-24T09:22:00+05:30"
    }
  ]
}
```

Response `200`:

```json
{
  "received": 2,
  "duplicates": 0,
  "unmapped": 2,
  "ignored": 0,
  "processed": 0
}
```

</details>

<details><summary><code>GET /api/v1/attendance/punches</code></summary>

Request: `GET /api/v1/attendance/punches?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f&state=UNMAPPED`

Response `200`:

```json
[
  {
    "id": "01a2a70f-7202-71c3-9dbf-69e412774eed",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "deviceId": "01a2a70f-71e2-79b2-a9e5-85e8bfb4435b",
    "deviceUserId": "1002",
    "punchedAt": "2026-12-24T03:52:00.000Z",
    "receivedAt": "2026-12-24T07:58:57.026Z",
    "state": "UNMAPPED",
    "note": null,
    "deviceName": "Main gate (left)"
  },
  {
    "id": "01a2a70f-7202-71c3-9dbf-69df34b85f3d",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "deviceId": "01a2a70f-71e2-79b2-a9e5-85e8bfb4435b",
    "deviceUserId": "1001",
    "punchedAt": "2026-12-24T03:34:00.000Z",
    "receivedAt": "2026-12-24T07:58:57.026Z",
    "state": "UNMAPPED",
    "note": null,
    "deviceName": "Main gate (left)"
  }
]
```

</details>

<details><summary><code>GET /api/v1/attendance/devices</code></summary>

Request: `GET /api/v1/attendance/devices`

Response `200`:

```json
[
  {
    "id": "01a2a70f-71e2-79b2-a9e5-85e8bfb4435b",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "Main gate (left)",
    "serialNo": "ZK-KPHB-001",
    "kind": "FINGERPRINT",
    "protocol": "JSON",
    "isActive": true,
    "lastSeenAt": null,
    "createdAt": "2026-12-24T07:58:56.994Z",
    "updatedAt": "2026-12-24T07:58:57.012Z",
    "online": false
  },
  {
    "id": "01a2a70f-71ed-74b0-b402-96dea345b2ae",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66e4-7540-9d43-820028298b74",
    "name": "Staff room",
    "serialNo": "ESSL-AMP-1",
    "kind": "FACE",
    "protocol": "ICLOCK",
    "isActive": true,
    "lastSeenAt": null,
    "createdAt": "2026-12-24T07:58:57.006Z",
    "updatedAt": "2026-12-24T07:58:57.006Z",
    "online": false
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/attendance/devices/{id}</code></summary>

Request: `PATCH /api/v1/attendance/devices/01a2a70f-71e2-79b2-a9e5-85e8bfb4435b`

```json
{
  "name": "Main gate (left)"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-71e2-79b2-a9e5-85e8bfb4435b",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "name": "Main gate (left)",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT",
  "protocol": "JSON",
  "isActive": true,
  "lastSeenAt": null,
  "createdAt": "2026-12-24T07:58:56.994Z",
  "updatedAt": "2026-12-24T07:58:57.012Z"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/devices/{id}/new-key</code></summary>

Request: `POST /api/v1/attendance/devices/01a2a70f-71e2-79b2-a9e5-85e8bfb4435b/new-key`

Response `200`:

```json
{
  "id": "01a2a70f-71e2-79b2-a9e5-85e8bfb4435b",
  "deviceKey": "01a2a70f-71e2-79b2-a9e5-85e8bfb4435b.JrpwQumWYRziTT1CSWJ_QxWiE8ma5a22"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/devices/{id}</code></summary>

Request: `DELETE /api/v1/attendance/devices/01a2a70f-72a7-77f0-90bf-53b92021c7d7`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/attendance/device-users</code></summary>

Request: `GET /api/v1/attendance/device-users?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
[
  {
    "id": "01a2a70f-721c-7cd0-926c-ad10a6911fd4",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "deviceUserId": "1001",
    "person": "STUDENT",
    "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
    "userId": null,
    "personName": "Aarav Reddy",
    "createdAt": "2026-12-24T07:58:57.052Z"
  },
  {
    "id": "01a2a70f-723e-7763-a372-9eda593c171a",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "deviceUserId": "9001",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a2a70e-754f-7793-8c0e-0c33f1b5e05d",
    "personName": "Jaya Sri K.",
    "createdAt": "2026-12-24T07:58:57.086Z"
  }
]
```

</details>

<details><summary><code>DELETE /api/v1/attendance/device-users/{id}</code></summary>

Request: `DELETE /api/v1/attendance/device-users/01a2a70f-723e-7763-a372-9eda593c171a`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /iclock/cdata</code></summary>

Request: `GET /iclock/cdata?SN=ESSL-AMP-1&options=all`

Response `200`:

```json
GET OPTION FROM: ESSL-AMP-1
ATTLOGStamp=None
OPERLOGStamp=9999
ATTPHOTOStamp=None
ErrorDelay=30
Delay=10
TransTimes=00:00;14:05
TransInterval=1
TransFlag=1111000000
Realtime=1
Encrypt=0
```

</details>

<details><summary><code>POST /iclock/cdata</code></summary>

Request: `POST /iclock/cdata?SN=ESSL-AMP-1&table=ATTLOG&Stamp=1`

Body (text/plain):
```
77	2026-12-23 09:03:00	0	1	0	0
77	2026-12-23 17:10:00	1	1	0	0
```

Response `200`:

```json
OK: 2
```

</details>

<details><summary><code>GET /iclock/getrequest</code></summary>

Request: `GET /iclock/getrequest?SN=ESSL-AMP-1`

Response `200`:

```json
OK
```

</details>

<details><summary><code>POST /iclock/devicecmd</code></summary>

Request: `POST /iclock/devicecmd?SN=ESSL-AMP-1`

Body (text/plain):
```
ID=1&Return=0&CMD=INFO
```

Response `200`:

```json
OK
```

</details>

## 9. Run an exam

**Principal or admin, faculty.** Create an exam type and grades, then the exam with its subjects. Enter marks by hand or upload a CSV, check the results, and lock the exam.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/exam-types` | Create an exam type | Permission `evaluation.settings.update` |
| 2 | `POST` | `/api/v1/grading-schemes` | Create a grading scheme | Permission `evaluation.settings.update` |
| 3 | `GET` | `/api/v1/exams/subject-options` | Subjects offered for a new exam | Permission `evaluation.exam.create` |
| 4 | `POST` | `/api/v1/exams` | Create an exam | Permission `evaluation.exam.create` |
| 5 | `GET` | `/api/v1/exams/{id}/marks` | Marks sheet of a section | Permission `evaluation.marks.view` |
| 6 | `PUT` | `/api/v1/exams/{id}/marks` | Save marks of a section | Permission `evaluation.marks.enter` |
| 7 | `POST` | `/api/v1/exams/{id}/marks/upload` | Upload marks from a CSV (check first with dryRun) | Permission `evaluation.marks.import` |
| 8 | `GET` | `/api/v1/exams/{id}/results` | Results with totals, grades and ranks | Permission `evaluation.marks.view` |
| 9 | `PUT` | `/api/v1/exams/{id}/remarks` | Save class teacher remarks | Permission `evaluation.marks.enter` |
| 10 | `POST` | `/api/v1/exams/{id}/lock` | Lock an exam (results go to the portal) | Permission `evaluation.exam.update` |
| 11 | `GET` | `/api/v1/exams/{id}/overview` | Overview of an exam (toppers, weak subjects, grade spread) | Permission `evaluation.marks.view` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/exams` | List exams | Permission `evaluation.exam.view` |
| `GET` | `/api/v1/exams/{id}` | Get an exam with its subjects and sections | Permission `evaluation.exam.view` |
| `PATCH` | `/api/v1/exams/{id}` | Edit an exam | Permission `evaluation.exam.update` |
| `DELETE` | `/api/v1/exams/{id}` | Delete an exam | Permission `evaluation.exam.delete` |
| `POST` | `/api/v1/exams/{id}/unlock` | Unlock an exam | Permission `evaluation.exam.update` |
| `GET` | `/api/v1/exams/{id}/remarks` | A section's class teacher remarks | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/exams/{id}/uploads` | List an exam's marks uploads | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/marks-uploads/{id}` | One marks upload (MKS-0001 …) with its excluded rows | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/exam-overview` | Overview of a year's exams | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/exam-types` | List exam types | Permission `evaluation.exam.view` |
| `PATCH` | `/api/v1/exam-types/{id}` | Edit an exam type | Permission `evaluation.settings.update` |
| `DELETE` | `/api/v1/exam-types/{id}` | Delete an exam type | Permission `evaluation.settings.update` |
| `GET` | `/api/v1/grading-schemes` | List grading schemes | Permission `evaluation.exam.view` |
| `PATCH` | `/api/v1/grading-schemes/{id}` | Edit a grading scheme | Permission `evaluation.settings.update` |
| `DELETE` | `/api/v1/grading-schemes/{id}` | Delete a grading scheme | Permission `evaluation.settings.update` |

<details><summary><code>POST /api/v1/exam-types</code></summary>

Request: `POST /api/v1/exam-types`

```json
{
  "name": "Unit test",
  "code": "UT",
  "description": "Monthly unit test",
  "sortOrder": 1
}
```

Response `201`:

```json
{
  "id": "01a2a70f-7410-78b1-a078-6873ff87f993",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Unit test",
  "code": "UT",
  "description": "Monthly unit test",
  "isActive": true,
  "sortOrder": 1,
  "negativeMarks": false,
  "createdAt": "2026-12-24T07:58:57.553Z",
  "updatedAt": "2026-12-24T07:58:57.553Z"
}
```

</details>

<details><summary><code>POST /api/v1/grading-schemes</code></summary>

Request: `POST /api/v1/grading-schemes`

```json
{
  "name": "Board grades",
  "isDefault": true,
  "bands": [
    {
      "grade": "A1",
      "minPercentage": 91,
      "gradePoint": 10,
      "remark": "Outstanding"
    },
    {
      "grade": "A2",
      "minPercentage": 81,
      "gradePoint": 9
    },
    {
      "grade": "B1",
      "minPercentage": 71,
      "gradePoint": 8
    },
    {
      "grade": "B2",
      "minPercentage": 61,
      "gradePoint": 7
    },
    {
      "grade": "C",
      "minPercentage": 35,
      "gradePoint": 5
    },
    {
      "grade": "F",
      "minPercentage": 0,
      "gradePoint": 0,
      "remark": "Needs improvement"
    }
  ]
}
```

Response `201`:

```json
{
  "id": "01a2a70f-7442-7cc1-bc45-53de74c5ca0f",
  "name": "Board grades",
  "bands": [
    {
      "grade": "A1",
      "minPercentage": 91,
      "gradePoint": 10,
      "remark": "Outstanding"
    },
    {
      "grade": "A2",
      "minPercentage": 81,
      "gradePoint": 9,
      "remark": null
    },
    {
      "grade": "B1",
      "minPercentage": 71,
      "gradePoint": 8,
      "remark": null
    }
  ],
  "isDefault": true,
  "examCount": 0
}
```

</details>

<details><summary><code>GET /api/v1/exams/subject-options</code></summary>

Request: `GET /api/v1/exams/subject-options?classId=01a2a70e-72f8-72a3-b53c-5a928bf95580&branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
{
  "appliesTo": {
    "classId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
    "label": "Junior (1st Year) › MPC › Regular (IPE)"
  },
  "sections": 2,
  "sectionsWithoutSubjects": 0,
  "subjects": [
    {
      "id": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "code": "CHE",
      "name": "Chemistry",
      "chapters": [],
      "sections": 2,
      "attachedTo": [
        "Junior (1st Year) › MPC › Regular (IPE)"
      ]
    },
    {
      "id": "01a2a70e-73fe-72e2-b418-7b57909a12af",
      "code": "ENG",
      "name": "English (Paper I)",
      "chapters": [],
      "sections": 2,
      "attachedTo": [
        "Junior (1st Year) › MPC › Regular (IPE)"
      ]
    },
    {
      "id": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "chapters": [
        {
          "id": "01a2a70e-7422-7242-8f68-386874343879",
          "name": "Matrices"
        },
        {
          "id": "01a2a70e-7422-7242-8f68-3852268f760b",
          "name": "Mathematical Induction"
        },
        {
          "id": "01a2a70e-7422-7242-8f68-38433e8a76ef",
          "name": "Functions and Relations"
        }
      ],
      "sections": 2,
      "attachedTo": [
        "Junior (1st Year) › MPC › Regular (IPE)"
      ]
    }
  ],
  "otherSubjects": [
    {
      "id": "01a2a70e-7403-7ee2-bfd3-24a3764b3cbc",
      "code": "BOT",
      "name": "Botany",
      "chapters": []
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/exams</code></summary>

Request: `POST /api/v1/exams`

```json
{
  "examTypeId": "01a2a70f-7410-78b1-a078-6873ff87f993",
  "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "name": "Unit test 3 (November)",
  "classId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "startsOn": "2026-11-16",
  "endsOn": "2026-11-19",
  "gradingSchemeId": "01a2a70f-7442-7cc1-bc45-53de74c5ca0f",
  "subjects": [
    {
      "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapterIds": [
        "01a2a70e-7422-7242-8f68-386874343879",
        "01a2a70e-7422-7242-8f68-3852268f760b"
      ]
    },
    {
      "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17"
    },
    {
      "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-18"
    },
    {
      "subjectId": "01a2a70e-73fe-72e2-b418-7b57909a12af",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-19"
    }
  ]
}
```

Response `201`:

```json
{
  "id": "01a2a70f-750f-7e30-acd5-02175708d768",
  "name": "Unit test 3 (November)",
  "sections": 2
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/marks</code></summary>

Request: `GET /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/marks?sectionId=01a2a70e-736a-7fa2-9cb1-ef0c564ad105`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a70f-750f-7e30-acd5-02175708d768",
    "name": "Unit test 3 (November 2026)",
    "status": "OPEN",
    "negativeMarks": false
  },
  "section": {
    "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
    "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
  },
  "subjects": [
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-0228c92114ee",
      "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a2a70e-7422-7242-8f68-386874343879",
          "name": "Matrices"
        },
        {
          "id": "01a2a70e-7422-7242-8f68-3852268f760b",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-023421faabe2",
      "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-02475f2dc1c6",
      "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "code": "CHE",
      "name": "Chemistry",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-18",
      "portion": null,
      "chapters": []
    }
  ],
  "canEnter": true,
  "students": [
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "rollNo": null,
      "marks": {}
    },
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "admissionNo": "SVJC/26/0001",
      "fullName": "Aarav Reddy",
      "rollNo": "101",
      "marks": {}
    }
  ]
}
```

</details>

<details><summary><code>PUT /api/v1/exams/{id}/marks</code></summary>

Request: `PUT /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/marks`

```json
{
  "sectionId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
  "entries": [
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
      "status": "PRESENT",
      "marks": 38
    },
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
      "status": "PRESENT",
      "marks": 44
    },
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "status": "PRESENT",
      "marks": 29
    },
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
      "status": "PRESENT",
      "marks": 44
    },
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
      "status": "PRESENT",
      "marks": 29
    },
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "status": "PRESENT",
      "marks": 47
    }
  ]
}
```

Response `200`:

```json
{
  "saved": 6,
  "cleared": 0
}
```

</details>

<details><summary><code>POST /api/v1/exams/{id}/marks/upload</code></summary>

Request: `POST /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/marks/upload`

```json
{
  "dryRun": false,
  "fileName": "english.csv",
  "rows": [
    {
      "Admission No": "SVJC/26/0002",
      "ENG": "30"
    },
    {
      "Admission No": "SVJC/26/0001",
      "ENG": "37"
    },
    {
      "Admission No": "SVJC/26/0007",
      "ENG": "44"
    },
    {
      "Admission No": "SVJC/26/0003",
      "ENG": "31"
    },
    {
      "Admission No": "NOPE-9",
      "ENG": "40"
    }
  ]
}
```

Response `200`:

```json
{
  "totalRows": 5,
  "readyRows": 4,
  "marksToSave": 4,
  "excluded": [
    {
      "row": 6,
      "admissionNo": "NOPE-9",
      "reasons": [
        "no student with admission number NOPE-9"
      ],
      "values": {
        "Admission No": "NOPE-9",
        "ENG": "40"
      }
    }
  ],
  "subjects": [
    "ENG"
  ],
  "unknownColumns": [],
  "saved": 4,
  "upload": {
    "id": "01a2a70f-75b6-73c1-a325-ad3550d01a83",
    "code": "MKS-0001"
  }
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/results</code></summary>

Request: `GET /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/results?sectionId=01a2a70e-736a-7fa2-9cb1-ef0c564ad105`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a70f-750f-7e30-acd5-02175708d768",
    "name": "Unit test 3 (November 2026)",
    "status": "OPEN",
    "negativeMarks": false
  },
  "gradingScheme": {
    "id": "01a2a70f-7442-7cc1-bc45-53de74c5ca0f",
    "name": "Board grades (2026)",
    "bands": [
      {
        "grade": "A1",
        "minPercentage": 91,
        "gradePoint": 10,
        "remark": "Outstanding"
      },
      {
        "grade": "A2",
        "minPercentage": 81,
        "gradePoint": 9,
        "remark": null
      },
      {
        "grade": "B1",
        "minPercentage": 71,
        "gradePoint": 8,
        "remark": null
      }
    ]
  },
  "internalExams": [],
  "subjects": [
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-0228c92114ee",
      "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a2a70e-7422-7242-8f68-386874343879",
          "name": "Matrices"
        },
        {
          "id": "01a2a70e-7422-7242-8f68-3852268f760b",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-023421faabe2",
      "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-02475f2dc1c6",
      "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "code": "CHE",
      "name": "Chemistry",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-18",
      "portion": null,
      "chapters": []
    }
  ],
  "sections": [
    {
      "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
    }
  ],
  "summary": {
    "students": 2,
    "passed": 2,
    "failed": 0,
    "incomplete": 0,
    "complete": 0,
    "averagePercentage": 74.5
  },
  "classFigures": {
    "students": 2,
    "averageTotal": 149,
    "topFive": [
      157,
      141
    ]
  },
  "students": [
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "admissionNo": "SVJC/26/0001",
      "fullName": "Aarav Reddy",
      "rollNo": "101",
      "section": {
        "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "subjectIds": [
        "01a2a70e-73ea-7430-b478-0c4205bab8a8",
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
        "01a2a70e-73f9-7070-bebc-f50d75568bc8",
        "01a2a70e-73fe-72e2-b418-7b57909a12af"
      ],
      "marks": {
        "01a2a70e-73ea-7430-b478-0c4205bab8a8": {
          "status": "PRESENT",
          "marks": 44
        },
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": {
          "status": "PRESENT",
          "marks": 29
        },
        "01a2a70e-73f9-7070-bebc-f50d75568bc8": {
          "status": "PRESENT",
          "marks": 47
        },
        "01a2a70e-73fe-72e2-b418-7b57909a12af": {
          "status": "PRESENT",
          "marks": 37
        }
      },
      "total": 157,
      "maxTotal": 200,
      "percentage": 78.5,
      "result": "PASS",
      "subjectGrades": {
        "01a2a70e-73ea-7430-b478-0c4205bab8a8": "A2",
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": "C",
        "01a2a70e-73f9-7070-bebc-f50d75568bc8": "A1",
        "01a2a70e-73fe-72e2-b418-7b57909a12af": "B1"
      },
      "grade": "B1",
      "gpa": 8,
      "sectionRank": 1,
      "examRank": 1,
      "subjectRanks": {
        "01a2a70e-73ea-7430-b478-0c4205bab8a8": 1,
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": 2,
        "01a2a70e-73f9-7070-bebc-f50d75568bc8": 1,
        "01a2a70e-73fe-72e2-b418-7b57909a12af": 2
      }
    },
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "rollNo": null,
      "section": {
        "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "subjectIds": [
        "01a2a70e-73ea-7430-b478-0c4205bab8a8",
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
        "01a2a70e-73f9-7070-bebc-f50d75568bc8",
        "01a2a70e-73fe-72e2-b418-7b57909a12af"
      ],
      "marks": {
        "01a2a70e-73ea-7430-b478-0c4205bab8a8": {
          "status": "PRESENT",
          "marks": 38
        },
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": {
          "status": "PRESENT",
          "marks": 44
        },
        "01a2a70e-73f9-7070-bebc-f50d75568bc8": {
          "status": "PRESENT",
          "marks": 29
        },
        "01a2a70e-73fe-72e2-b418-7b57909a12af": {
          "status": "PRESENT",
          "marks": 30
        }
      },
      "total": 141,
      "maxTotal": 200,
      "percentage": 70.5,
      "result": "PASS",
      "subjectGrades": {
        "01a2a70e-73ea-7430-b478-0c4205bab8a8": "B1",
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": "A2",
        "01a2a70e-73f9-7070-bebc-f50d75568bc8": "C",
        "01a2a70e-73fe-72e2-b418-7b57909a12af": "C"
      },
      "grade": "B2",
      "gpa": 6.75,
      "sectionRank": 2,
      "examRank": 2,
      "subjectRanks": {
        "01a2a70e-73ea-7430-b478-0c4205bab8a8": 2,
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": 1,
        "01a2a70e-73f9-7070-bebc-f50d75568bc8": 2,
        "01a2a70e-73fe-72e2-b418-7b57909a12af": 4
      }
    }
  ]
}
```

</details>

<details><summary><code>PUT /api/v1/exams/{id}/remarks</code></summary>

Request: `PUT /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/remarks`

```json
{
  "sectionId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
  "entries": [
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "remark": "Good progress; revise Chemistry."
    }
  ]
}
```

Response `200`:

```json
{
  "saved": 1,
  "removed": 0
}
```

</details>

<details><summary><code>POST /api/v1/exams/{id}/lock</code></summary>

Request: `POST /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/lock`

Response `200`:

```json
{
  "id": "01a2a70f-750f-7e30-acd5-02175708d768",
  "status": "LOCKED"
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/overview</code></summary>

Request: `GET /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/overview`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a70f-750f-7e30-acd5-02175708d768",
    "name": "Unit test 3 (November 2026)",
    "status": "LOCKED"
  },
  "everything": {
    "students": 4,
    "passed": 2,
    "failed": 0,
    "incomplete": 2,
    "complete": 0,
    "passPercentage": 100,
    "averagePercentage": 74.5,
    "highestPercentage": 78.5,
    "toppers": [
      {
        "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
        "fullName": "Aarav Reddy",
        "admissionNo": "SVJC/26/0001",
        "percentage": 78.5,
        "examRank": 1
      },
      {
        "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
        "fullName": "Bhavya Sharma",
        "admissionNo": "SVJC/26/0002",
        "percentage": 70.5,
        "examRank": 2
      }
    ]
  },
  "byBranch": [
    {
      "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "label": "KPHB Campus",
      "students": 4,
      "passed": 2,
      "failed": 0,
      "incomplete": 2,
      "complete": 0,
      "passPercentage": 100,
      "averagePercentage": 74.5,
      "highestPercentage": 78.5,
      "toppers": [
        {
          "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
          "fullName": "Bhavya Sharma",
          "admissionNo": "SVJC/26/0002",
          "percentage": 70.5,
          "examRank": 2
        }
      ]
    }
  ],
  "byGroup": [
    {
      "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
      "label": "Junior (1st Year) › MPC",
      "students": 4,
      "passed": 2,
      "failed": 0,
      "incomplete": 2,
      "complete": 0,
      "passPercentage": 100,
      "averagePercentage": 74.5,
      "highestPercentage": 78.5,
      "toppers": [
        {
          "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
          "fullName": "Bhavya Sharma",
          "admissionNo": "SVJC/26/0002",
          "percentage": 70.5,
          "examRank": 2
        }
      ]
    }
  ],
  "bySection": [
    {
      "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "students": 2,
      "passed": 2,
      "failed": 0,
      "incomplete": 0,
      "complete": 0,
      "passPercentage": 100,
      "averagePercentage": 74.5,
      "highestPercentage": 78.5,
      "toppers": [
        {
          "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
          "fullName": "Bhavya Sharma",
          "admissionNo": "SVJC/26/0002",
          "percentage": 70.5,
          "examRank": 2
        }
      ]
    },
    {
      "id": "01a2a70e-737a-7e10-afb9-492dda031cc4",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "students": 2,
      "passed": 0,
      "failed": 0,
      "incomplete": 2,
      "complete": 0,
      "passPercentage": null,
      "averagePercentage": null,
      "highestPercentage": null,
      "toppers": []
    }
  ],
  "subjects": [
    {
      "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 82,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 73,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "code": "CHE",
      "name": "Chemistry",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 76,
      "passPercentage": 100,
      "highest": 47
    }
  ],
  "weakSubjects": [
    {
      "subjectId": "01a2a70e-73fe-72e2-b418-7b57909a12af",
      "code": "ENG",
      "name": "English (Paper I)",
      "maxMarks": 50,
      "students": 4,
      "averagePercentage": 71,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 73,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "code": "CHE",
      "name": "Chemistry",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 76,
      "passPercentage": 100,
      "highest": 47
    }
  ],
  "gradeSpread": [
    {
      "grade": "A1",
      "students": 0
    },
    {
      "grade": "A2",
      "students": 0
    },
    {
      "grade": "B1",
      "students": 1
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/exams</code></summary>

Request: `GET /api/v1/exams?academicYearId=01a2a70e-72ac-7ec1-8eac-dd29e17c1802`

Response `200`:

```json
[
  {
    "id": "01a2a70f-750f-7e30-acd5-02175708d768",
    "name": "Unit test 3 (November 2026)",
    "examType": {
      "name": "Unit test",
      "code": "UT"
    },
    "academicYear": {
      "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "name": "2026-27"
    },
    "appliesTo": {
      "classId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
      "label": "Junior (1st Year) › MPC › Regular (IPE)"
    },
    "branch": {
      "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "name": "KPHB Campus"
    },
    "startsOn": "2026-11-16",
    "endsOn": "2026-11-19",
    "status": "OPEN",
    "negativeMarks": false,
    "subjectCount": 4,
    "marksEntered": 0,
    "internalExams": [],
    "consolidatedExams": [],
    "ownWeight": null
  }
]
```

</details>

<details><summary><code>GET /api/v1/exams/{id}</code></summary>

Request: `GET /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768`

Response `200`:

```json
{
  "id": "01a2a70f-750f-7e30-acd5-02175708d768",
  "name": "Unit test 3 (November 2026)",
  "examType": {
    "id": "01a2a70f-7410-78b1-a078-6873ff87f993",
    "name": "Unit test",
    "code": "UT"
  },
  "academicYear": {
    "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
    "name": "2026-27"
  },
  "appliesTo": {
    "classId": "01a2a70e-72f8-72a3-b53c-5a928bf95580",
    "label": "Junior (1st Year) › MPC › Regular (IPE)"
  },
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus"
  },
  "startsOn": "2026-11-16",
  "endsOn": "2026-11-19",
  "status": "OPEN",
  "negativeMarks": false,
  "internalExams": [],
  "consolidatedExams": [],
  "ownWeight": null,
  "gradingScheme": {
    "id": "01a2a70f-7442-7cc1-bc45-53de74c5ca0f",
    "name": "Board grades (2026)",
    "own": true
  },
  "subjects": [
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-0228c92114ee",
      "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a2a70e-7422-7242-8f68-386874343879",
          "name": "Matrices"
        },
        {
          "id": "01a2a70e-7422-7242-8f68-3852268f760b",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-023421faabe2",
      "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a2a70f-750f-7e30-acd5-02475f2dc1c6",
      "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
      "code": "CHE",
      "name": "Chemistry",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-18",
      "portion": null,
      "chapters": []
    }
  ],
  "sections": [
    {
      "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "branchName": "KPHB Campus",
      "subjectIds": [
        "01a2a70e-73ea-7430-b478-0c4205bab8a8",
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
        "01a2a70e-73f9-7070-bebc-f50d75568bc8",
        "01a2a70e-73fe-72e2-b418-7b57909a12af"
      ],
      "students": 2,
      "marksExpected": 8,
      "marksEntered": 0,
      "canEnter": true
    },
    {
      "id": "01a2a70e-737a-7e10-afb9-492dda031cc4",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "branchName": "KPHB Campus",
      "subjectIds": [
        "01a2a70e-73ea-7430-b478-0c4205bab8a8",
        "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
        "01a2a70e-73f9-7070-bebc-f50d75568bc8",
        "01a2a70e-73fe-72e2-b418-7b57909a12af"
      ],
      "students": 2,
      "marksExpected": 8,
      "marksEntered": 0,
      "canEnter": true
    }
  ],
  "uploadCount": 0
}
```

</details>

<details><summary><code>PATCH /api/v1/exams/{id}</code></summary>

Request: `PATCH /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768`

```json
{
  "name": "Unit test 3 (November 2026)"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-750f-7e30-acd5-02175708d768",
  "updated": true
}
```

</details>

<details><summary><code>DELETE /api/v1/exams/{id}</code></summary>

Request: `DELETE /api/v1/exams/01a2a70f-76dd-7610-8bb4-802534ea7bf1`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/exams/{id}/unlock</code></summary>

Request: `POST /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/unlock`

Response `200`:

```json
{
  "id": "01a2a70f-750f-7e30-acd5-02175708d768",
  "status": "OPEN"
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/remarks</code></summary>

Request: `GET /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/remarks?sectionId=01a2a70e-736a-7fa2-9cb1-ef0c564ad105`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a70f-750f-7e30-acd5-02175708d768",
    "name": "Unit test 3 (November 2026)",
    "status": "OPEN"
  },
  "section": {
    "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
    "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
  },
  "canEnter": true,
  "students": [
    {
      "studentId": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "rollNo": null,
      "percentage": 70.5,
      "grade": "B2",
      "result": "PASS",
      "remark": null
    },
    {
      "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "admissionNo": "SVJC/26/0001",
      "fullName": "Aarav Reddy",
      "rollNo": "101",
      "percentage": 78.5,
      "grade": "B1",
      "result": "PASS",
      "remark": "Good progress; revise Chemistry."
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/uploads</code></summary>

Request: `GET /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/uploads`

Response `200`:

```json
[
  {
    "id": "01a2a70f-75b6-73c1-a325-ad3550d01a83",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "number": 1,
    "examId": "01a2a70f-750f-7e30-acd5-02175708d768",
    "fileName": "english.csv",
    "totalRows": 5,
    "savedCount": 4,
    "excludedCount": 1,
    "uploadedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
    "createdAt": "2026-12-24T07:58:57.974Z",
    "code": "MKS-0001",
    "uploadedByName": "Lakshmi Prasad"
  }
]
```

</details>

<details><summary><code>GET /api/v1/marks-uploads/{id}</code></summary>

Request: `GET /api/v1/marks-uploads/01a2a70f-75b6-73c1-a325-ad3550d01a83`

Response `200`:

```json
{
  "id": "01a2a70f-75b6-73c1-a325-ad3550d01a83",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "number": 1,
  "examId": "01a2a70f-750f-7e30-acd5-02175708d768",
  "fileName": "english.csv",
  "totalRows": 5,
  "savedCount": 4,
  "excludedCount": 1,
  "excludedRows": [
    {
      "row": 6,
      "values": {
        "ENG": "40",
        "Admission No": "NOPE-9"
      },
      "reasons": [
        "no student with admission number NOPE-9"
      ],
      "admissionNo": "NOPE-9"
    }
  ],
  "uploadedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
  "createdAt": "2026-12-24T07:58:57.974Z",
  "code": "MKS-0001",
  "uploadedByName": "Lakshmi Prasad",
  "exam": {
    "id": "01a2a70f-750f-7e30-acd5-02175708d768",
    "name": "Unit test 3 (November 2026)"
  }
}
```

</details>

<details><summary><code>GET /api/v1/exam-overview</code></summary>

Request: `GET /api/v1/exam-overview?academicYearId=01a2a70e-72ac-7ec1-8eac-dd29e17c1802`

Response `200`:

```json
[
  {
    "id": "01a2a70f-750f-7e30-acd5-02175708d768",
    "name": "Unit test 3 (November 2026)",
    "examType": {
      "name": "Unit test",
      "code": "UT"
    },
    "startsOn": "2026-11-16",
    "status": "LOCKED",
    "students": 4,
    "passed": 2,
    "failed": 0,
    "incomplete": 2,
    "complete": 0,
    "passPercentage": 100,
    "averagePercentage": 74.5
  }
]
```

</details>

<details><summary><code>GET /api/v1/exam-types</code></summary>

Request: `GET /api/v1/exam-types`

Response `200`:

```json
[
  {
    "id": "01a2a70f-7410-78b1-a078-6873ff87f993",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Unit test",
    "code": "UT",
    "description": "Monthly unit test",
    "isActive": true,
    "sortOrder": 1,
    "negativeMarks": false,
    "createdAt": "2026-12-24T07:58:57.553Z",
    "updatedAt": "2026-12-24T07:58:57.553Z",
    "examCount": 0,
    "subjects": []
  },
  {
    "id": "01a2a70f-7416-7b63-8c07-401d41d840ec",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "Quarterly",
    "code": "QTR",
    "description": "Quarterly examination (all subjects)",
    "isActive": true,
    "sortOrder": 2,
    "negativeMarks": false,
    "createdAt": "2026-12-24T07:58:57.558Z",
    "updatedAt": "2026-12-24T07:58:57.569Z",
    "examCount": 0,
    "subjects": []
  },
  {
    "id": "01a2a70f-742b-76f3-8669-4d6dcf91e14c",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "JEE Mains test",
    "code": "MAINS",
    "description": null,
    "isActive": true,
    "sortOrder": 3,
    "negativeMarks": true,
    "createdAt": "2026-12-24T07:58:57.580Z",
    "updatedAt": "2026-12-24T07:58:57.580Z",
    "examCount": 0,
    "subjects": [
      {
        "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
        "code": "PHY",
        "name": "Physics",
        "maxMarks": 100,
        "passMarks": null
      },
      {
        "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
        "code": "CHE",
        "name": "Chemistry",
        "maxMarks": 100,
        "passMarks": null
      },
      {
        "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
        "code": "MATH1A",
        "name": "Mathematics IA",
        "maxMarks": 100,
        "passMarks": null
      }
    ]
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/exam-types/{id}</code></summary>

Request: `PATCH /api/v1/exam-types/01a2a70f-7416-7b63-8c07-401d41d840ec`

```json
{
  "description": "Quarterly examination (all subjects)"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-7416-7b63-8c07-401d41d840ec",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "name": "Quarterly",
  "code": "QTR",
  "description": "Quarterly examination (all subjects)",
  "isActive": true,
  "sortOrder": 2,
  "negativeMarks": false,
  "createdAt": "2026-12-24T07:58:57.558Z",
  "updatedAt": "2026-12-24T07:58:57.569Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/exam-types/{id}</code></summary>

Request: `DELETE /api/v1/exam-types/01a2a70f-741b-73f1-8e78-efb036f6c593`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/grading-schemes</code></summary>

Request: `GET /api/v1/grading-schemes`

Response `200`:

```json
[
  {
    "id": "01a2a70f-7442-7cc1-bc45-53de74c5ca0f",
    "name": "Board grades (2026)",
    "bands": [
      {
        "grade": "A1",
        "minPercentage": 91,
        "gradePoint": 10,
        "remark": "Outstanding"
      },
      {
        "grade": "A2",
        "minPercentage": 81,
        "gradePoint": 9,
        "remark": null
      },
      {
        "grade": "B1",
        "minPercentage": 71,
        "gradePoint": 8,
        "remark": null
      }
    ],
    "isDefault": true,
    "examCount": 0
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/grading-schemes/{id}</code></summary>

Request: `PATCH /api/v1/grading-schemes/01a2a70f-7442-7cc1-bc45-53de74c5ca0f`

```json
{
  "name": "Board grades (2026)"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-7442-7cc1-bc45-53de74c5ca0f",
  "name": "Board grades (2026)",
  "bands": [
    {
      "grade": "A1",
      "minPercentage": 91,
      "gradePoint": 10,
      "remark": "Outstanding"
    },
    {
      "grade": "A2",
      "minPercentage": 81,
      "gradePoint": 9,
      "remark": null
    },
    {
      "grade": "B1",
      "minPercentage": 71,
      "gradePoint": 8,
      "remark": null
    }
  ],
  "isDefault": true,
  "examCount": 0
}
```

</details>

<details><summary><code>DELETE /api/v1/grading-schemes/{id}</code></summary>

Request: `DELETE /api/v1/grading-schemes/01a2a70f-744b-7363-9d93-19fbc9068b32`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

## 10. Print report cards

**Principal or admin.** Set the title, logo, brand color and signatures, preview with made-up marks, then download one PDF per student or section. Consolidated cards (several exams with weights) are for schools.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `PUT` | `/api/v1/report-card-settings` | Change report card settings | Permission `evaluation.settings.update` |
| 2 | `PUT` | `/api/v1/report-card-settings/logo` | Upload the report card logo | Permission `evaluation.settings.update` |
| 3 | `PUT` | `/api/v1/report-card-settings/branches/{branchId}/{image}` | Upload a branch's signature or stamp | Permission `evaluation.settings.update` |
| 4 | `POST` | `/api/v1/report-card-settings/preview` | Preview a report card with the settings as typed (PDF) | Permission `evaluation.settings.update` |
| 5 | `GET` | `/api/v1/exams/{id}/report-cards/{studentId}` | One student's report card (PDF) | Permission `evaluation.marks.view` |
| 6 | `GET` | `/api/v1/exams/{id}/report-cards` | Report cards in one PDF (section or branch) | Permission `evaluation.marks.view` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/exams/{id}/consolidated-report-cards` | Schools: consolidated report cards in one PDF | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/exams/{id}/consolidated-report-cards/{studentId}` | Schools: one student's consolidated report card (PDF) | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/report-card-settings` | Report card settings | Permission `evaluation.exam.view` |
| `GET` | `/api/v1/report-card-settings/logo` | The report card logo (image) | Permission `evaluation.exam.view` |
| `DELETE` | `/api/v1/report-card-settings/logo` | Remove the report card logo | Permission `evaluation.settings.update` |
| `GET` | `/api/v1/report-card-settings/branches` | Branches, and whether each has a signature and stamp | Permission `evaluation.settings.update` |
| `GET` | `/api/v1/report-card-settings/branches/{branchId}/{image}` | A branch's signature or stamp (image) | Permission `evaluation.settings.update` |
| `DELETE` | `/api/v1/report-card-settings/branches/{branchId}/{image}` | Remove a branch's signature or stamp | Permission `evaluation.settings.update` |

<details><summary><code>PUT /api/v1/report-card-settings</code></summary>

Request: `PUT /api/v1/report-card-settings`

```json
{
  "title": "Progress report",
  "headerLine": "Sri Vidya Junior College, KPHB, Hyderabad",
  "footerNote": "This is a computer-generated report card.",
  "signatureLabels": [
    "Class teacher",
    "Principal",
    "Parent"
  ],
  "primaryColor": "#1d4ed8",
  "watermark": true
}
```

Response `200`:

```json
{
  "title": "Progress report",
  "headerLine": "Sri Vidya Junior College, KPHB, Hyderabad",
  "footerNote": "This is a computer-generated report card.",
  "signatureLabels": [
    "Class teacher",
    "Principal",
    "Parent"
  ],
  "primaryColor": "#1d4ed8",
  "watermark": true,
  "hasLogo": false
}
```

</details>

<details><summary><code>PUT /api/v1/report-card-settings/logo</code></summary>

Request: `PUT /api/v1/report-card-settings/logo`

Form fields (multipart):
```
{
  "file": "<file logo.png>"
}
```

Response `200`:

```json
{
  "hasLogo": true
}
```

</details>

<details><summary><code>PUT /api/v1/report-card-settings/branches/{branchId}/{image}</code></summary>

Request: `PUT /api/v1/report-card-settings/branches/01a2a70e-66dc-7f33-9a09-becc7764fe6f/signature`

Form fields (multipart):
```
{
  "file": "<file signature.png>"
}
```

Response `200`:

```json
{
  "saved": true
}
```

</details>

<details><summary><code>POST /api/v1/report-card-settings/preview</code></summary>

Request: `POST /api/v1/report-card-settings/preview`

```json
{
  "title": "Progress report",
  "primaryColor": "#1d4ed8",
  "card": "PROGRESS",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f"
}
```

Response `200`:

A file: `application/pdf`, 5286 bytes, `attachment; filename*=UTF-8''preview.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/report-cards/{studentId}</code></summary>

Request: `GET /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/report-cards/01a2a70f-6b5a-70d3-86db-e911ca51ef7c`

Response `200`:

A file: `application/pdf`, 3530 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20SVJC_26_0001%20report%20card.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/report-cards</code></summary>

Request: `GET /api/v1/exams/01a2a70f-750f-7e30-acd5-02175708d768/report-cards?sectionId=01a2a70e-736a-7fa2-9cb1-ef0c564ad105`

Response `200`:

A file: `application/pdf`, 5444 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20Junior%20(1st%20Year)%20_%20MPC%20_%20Regular%20(IPE)%20_%20A%20report%20cards.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/consolidated-report-cards</code></summary>

Request: `GET /api/v1/exams/01a2a70e-6c45-7281-813f-813ef8901968/consolidated-report-cards?sectionId=01a2a70e-6b0d-73d3-a13b-090cb52a69c3`

Response `200`:

A file: `application/pdf`, 2449 bytes, `attachment; filename*=UTF-8''Half-yearly%20Class%203%20_%20A%20consolidated%20report%20cards.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/consolidated-report-cards/{studentId}</code></summary>

Request: `GET /api/v1/exams/01a2a70e-6c45-7281-813f-813ef8901968/consolidated-report-cards/01a2a70e-6b63-7c40-a9c3-46c8b141da00`

Response `200`:

A file: `application/pdf`, 2449 bytes, `attachment; filename*=UTF-8''Half-yearly%20LF-101%20report%20card.pdf`.

</details>

<details><summary><code>GET /api/v1/report-card-settings</code></summary>

Request: `GET /api/v1/report-card-settings`

Response `200`:

```json
{
  "title": "Progress report",
  "headerLine": null,
  "footerNote": null,
  "signatureLabels": [
    "Class teacher",
    "Principal",
    "Parent"
  ],
  "primaryColor": null,
  "watermark": true,
  "hasLogo": false,
  "reports": {
    "reportCard": true,
    "internalExams": false,
    "consolidated": false,
    "progressReport": true
  }
}
```

</details>

<details><summary><code>GET /api/v1/report-card-settings/logo</code></summary>

Request: `GET /api/v1/report-card-settings/logo`

Response `200`:

A file: `image/png`, 70 bytes.

</details>

<details><summary><code>DELETE /api/v1/report-card-settings/logo</code></summary>

Request: `DELETE /api/v1/report-card-settings/logo`

Response `200`:

```json
{
  "hasLogo": false
}
```

</details>

<details><summary><code>GET /api/v1/report-card-settings/branches</code></summary>

Request: `GET /api/v1/report-card-settings/branches`

Response `200`:

```json
[
  {
    "branchId": "01a2a70e-66e4-7540-9d43-820028298b74",
    "name": "Ameerpet Campus",
    "hasSignature": false,
    "hasStamp": false
  },
  {
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus",
    "hasSignature": true,
    "hasStamp": false
  }
]
```

</details>

<details><summary><code>GET /api/v1/report-card-settings/branches/{branchId}/{image}</code></summary>

Request: `GET /api/v1/report-card-settings/branches/01a2a70e-66dc-7f33-9a09-becc7764fe6f/signature`

Response `200`:

A file: `image/png`, 70 bytes.

</details>

<details><summary><code>DELETE /api/v1/report-card-settings/branches/{branchId}/{image}</code></summary>

Request: `DELETE /api/v1/report-card-settings/branches/01a2a70e-66dc-7f33-9a09-becc7764fe6f/signature`

Response `200`:

```json
{
  "removed": true
}
```

</details>

## 11. Public exams and progress reports (+2)

**Principal or admin of an Intermediate college.** Add the usual board and entrance exams, upload their result sheets, and get each student’s progress report: every exam with ranks and the CPI, public results and attendance.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/public-exam-types/usual` | Add the usual +2 public exams | Permission `evaluation.settings.update` |
| 2 | `GET` | `/api/v1/public-exam-types` | List public exams (IPE, JEE, NEET …) and their papers | Permission `evaluation.exam.view` |
| 3 | `POST` | `/api/v1/public-exam-results/upload` | Upload a public exam result sheet (or only check it) | Permission `evaluation.marks.import` |
| 4 | `GET` | `/api/v1/public-exam-results` | List public exam results | Permission `evaluation.marks.view` |
| 5 | `GET` | `/api/v1/progress-reports/{studentId}` | One student's progress report (exams, ranks, CPI) | Permission `evaluation.marks.view` |
| 6 | `GET` | `/api/v1/progress-reports/{studentId}/pdf` | One student's progress report (PDF) | Permission `evaluation.marks.view` |
| 7 | `GET` | `/api/v1/progress-reports` | Progress reports of a section in one PDF | Permission `evaluation.marks.view` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `POST` | `/api/v1/marks-report` | Marks of chosen students in every exam of some types | Permission `evaluation.marks.view` |
| `POST` | `/api/v1/public-exam-types` | Create a public exam with its papers | Permission `evaluation.settings.update` |
| `PATCH` | `/api/v1/public-exam-types/{id}` | Edit a public exam or its papers | Permission `evaluation.settings.update` |
| `DELETE` | `/api/v1/public-exam-types/{id}` | Delete a public exam without results | Permission `evaluation.settings.update` |
| `DELETE` | `/api/v1/public-exam-results/{id}` | Delete a student's public exam result | Permission `evaluation.marks.import` |

<details><summary><code>POST /api/v1/public-exam-types/usual</code></summary>

Request: `POST /api/v1/public-exam-types/usual`

Response `201`:

```json
{
  "added": [
    "Jr Inter IPE",
    "Jr Inter Betterment",
    "Sr Inter IPE",
    "JEE Main",
    "JEE Advanced",
    "EAMCET",
    "NEET"
  ]
}
```

</details>

<details><summary><code>GET /api/v1/public-exam-types</code></summary>

Request: `GET /api/v1/public-exam-types`

Response `200`:

```json
[
  {
    "id": "01a2a70f-771c-7c73-807b-1d6f223188d9",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "EAMCET",
    "code": "EAMCET",
    "stage": "ENTRANCE",
    "isActive": true,
    "sortOrder": 0,
    "createdAt": "2026-12-24T07:58:58.332Z",
    "updatedAt": "2026-12-24T07:58:58.332Z",
    "resultCount": 0,
    "papers": [
      {
        "id": "01a2a70f-771d-7d30-a8db-d6bbb1277866",
        "code": "MAT",
        "name": "Maths",
        "maxMarks": 80
      },
      {
        "id": "01a2a70f-771d-7d30-a8db-d6db84221731",
        "code": "BOT",
        "name": "Botany",
        "maxMarks": 40
      },
      {
        "id": "01a2a70f-771e-79e1-ac1d-e4a727e8f6b6",
        "code": "ZOO",
        "name": "Zoology",
        "maxMarks": 40
      }
    ]
  },
  {
    "id": "01a2a70f-7719-7911-ad90-ea1140f454aa",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "JEE Advanced",
    "code": "JEE-ADV",
    "stage": "ENTRANCE",
    "isActive": true,
    "sortOrder": 0,
    "createdAt": "2026-12-24T07:58:58.329Z",
    "updatedAt": "2026-12-24T07:58:58.329Z",
    "resultCount": 0,
    "papers": [
      {
        "id": "01a2a70f-771a-7a32-8f00-0d2a3e2803f4",
        "code": "MAT",
        "name": "Maths",
        "maxMarks": 120
      },
      {
        "id": "01a2a70f-771a-7a32-8f00-0d4e0d309235",
        "code": "PHY",
        "name": "Physics",
        "maxMarks": 120
      },
      {
        "id": "01a2a70f-771b-7ff1-92cc-d500ae1e030b",
        "code": "CHE",
        "name": "Chemistry",
        "maxMarks": 120
      }
    ]
  },
  {
    "id": "01a2a70f-7716-7f60-b600-71af1e31625f",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "name": "JEE Main",
    "code": "JEE-MAIN",
    "stage": "ENTRANCE",
    "isActive": true,
    "sortOrder": 0,
    "createdAt": "2026-12-24T07:58:58.326Z",
    "updatedAt": "2026-12-24T07:58:58.326Z",
    "resultCount": 0,
    "papers": [
      {
        "id": "01a2a70f-7717-7a40-bcbf-70f521c61e82",
        "code": "MAT",
        "name": "Maths",
        "maxMarks": 100
      },
      {
        "id": "01a2a70f-7718-74b3-8e78-496b69cc5b9e",
        "code": "PHY",
        "name": "Physics",
        "maxMarks": 100
      },
      {
        "id": "01a2a70f-7718-74b3-8e78-4986e6cc748c",
        "code": "CHE",
        "name": "Chemistry",
        "maxMarks": 100
      }
    ]
  }
]
```

</details>

<details><summary><code>POST /api/v1/public-exam-results/upload</code></summary>

Request: `POST /api/v1/public-exam-results/upload`

```json
{
  "typeId": "01a2a70f-7700-7d53-a806-f5aeb7a9f0cd",
  "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "dryRun": false,
  "fileName": "jr-inter-ipe.csv",
  "rows": [
    {
      "Admission No": "SVJC/26/0001",
      "Hall Ticket": "2658101234",
      "SAN": "96",
      "ENG": "91",
      "M1A": "74",
      "M1B": "72",
      "PHY": "58",
      "CHE": "57",
      "Result": "PASS"
    },
    {
      "Admission No": "NOPE-9",
      "Hall Ticket": "2658109999",
      "SAN": "80"
    }
  ]
}
```

Response `200`:

```json
{
  "totalRows": 2,
  "readyRows": 1,
  "excluded": [
    {
      "row": 3,
      "admissionNo": "NOPE-9",
      "reasons": [
        "no student with this admission number was in a section in that year"
      ]
    }
  ],
  "papers": [
    "Sanskrit",
    "English",
    "Maths 1A",
    "Maths 1B",
    "Physics",
    "Chemistry"
  ],
  "unknownColumns": [],
  "saved": 1,
  "replaced": 0
}
```

</details>

<details><summary><code>GET /api/v1/public-exam-results</code></summary>

Request: `GET /api/v1/public-exam-results?academicYearId=01a2a70e-72ac-7ec1-8eac-dd29e17c1802&typeId=01a2a70f-7700-7d53-a806-f5aeb7a9f0cd`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a70f-7753-72b2-abd7-1bd9e9c067e9",
      "type": {
        "id": "01a2a70f-7700-7d53-a806-f5aeb7a9f0cd",
        "name": "Jr Inter IPE",
        "code": "JR-IPE",
        "stage": "FIRST_YEAR"
      },
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "hallTicket": "2658101234",
      "applicationNo": null,
      "marks": [
        {
          "id": "01a2a70f-7702-79b1-b756-904bd10b6db4",
          "code": "SAN",
          "name": "Sanskrit",
          "maxMarks": 100,
          "marks": 96
        },
        {
          "id": "01a2a70f-7703-7b40-b772-7d5215978153",
          "code": "ENG",
          "name": "English",
          "maxMarks": 100,
          "marks": 91
        },
        {
          "id": "01a2a70f-7703-7b40-b772-7d7e9129abf7",
          "code": "M1A",
          "name": "Maths 1A",
          "maxMarks": 75,
          "marks": 74
        }
      ],
      "total": 448,
      "maxTotal": 470,
      "percentage": 95.32,
      "grade": null,
      "result": "PASS",
      "rank": null,
      "categoryRank": null,
      "category": null,
      "examMode": null,
      "note": null,
      "student": {
        "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
        "fullName": "Aarav Reddy",
        "admissionNo": "SVJC/26/0001"
      },
      "academicYear": "2026-27",
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "createdAt": "2026-12-24T07:58:58.387Z"
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

</details>

<details><summary><code>GET /api/v1/progress-reports/{studentId}</code></summary>

Request: `GET /api/v1/progress-reports/01a2a70f-6b5a-70d3-86db-e911ca51ef7c?from=2026-06-01&to=2027-03-31`

Response `200`:

```json
{
  "organizationName": "Sri Vidya Junior College",
  "student": {
    "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
    "fullName": "Aarav Reddy Reddy",
    "admissionNo": "SVJC/26/0001",
    "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "academicYear": "2026-27",
    "rollNo": "101",
    "branch": "KPHB Campus",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "parentName": "Srinivas Reddy"
  },
  "period": {
    "from": "2026-06-01",
    "to": "2027-03-31"
  },
  "examTypes": [
    {
      "type": {
        "id": "01a2a70f-7410-78b1-a078-6873ff87f993",
        "name": "Unit test",
        "code": "UT"
      },
      "subjects": [
        {
          "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
          "code": "MATH1A",
          "name": "Mathematics IA"
        },
        {
          "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
          "code": "PHY",
          "name": "Physics"
        },
        {
          "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
          "code": "CHE",
          "name": "Chemistry"
        }
      ],
      "exams": [
        {
          "id": "01a2a70f-750f-7e30-acd5-02175708d768",
          "name": "Unit test 3 (November 2026)",
          "date": "2026-11-16",
          "marks": {
            "01a2a70e-73ea-7430-b478-0c4205bab8a8": {
              "status": "PRESENT",
              "marks": 44
            },
            "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": {
              "status": "PRESENT",
              "marks": 29
            },
            "01a2a70e-73f9-7070-bebc-f50d75568bc8": {
              "status": "PRESENT",
              "marks": 47
            },
            "01a2a70e-73fe-72e2-b418-7b57909a12af": {
              "status": "PRESENT",
              "marks": 37
            }
          },
          "subjectRanks": {
            "01a2a70e-73ea-7430-b478-0c4205bab8a8": 1,
            "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": 2,
            "01a2a70e-73f9-7070-bebc-f50d75568bc8": 1,
            "01a2a70e-73fe-72e2-b418-7b57909a12af": 2
          },
          "total": 157,
          "maxTotal": 200,
          "percentage": 78.5,
          "result": "PASS",
          "rank": 1,
          "attended": true,
          "cpi": 78.5,
          "classFigures": {
            "students": 2,
            "averageTotal": 149,
            "topFive": [
              157,
              141
            ]
          }
        }
      ],
      "cpi": 78.5,
      "averageRank": 1
    }
  ],
  "publicExams": {
    "results": [
      {
        "id": "01a2a70f-7753-72b2-abd7-1bd9e9c067e9",
        "type": {
          "id": "01a2a70f-7700-7d53-a806-f5aeb7a9f0cd",
          "name": "Jr Inter IPE",
          "code": "JR-IPE",
          "stage": "FIRST_YEAR"
        },
        "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "hallTicket": "2658101234",
        "applicationNo": null,
        "marks": [
          {
            "id": "01a2a70f-7702-79b1-b756-904bd10b6db4",
            "code": "SAN",
            "name": "Sanskrit",
            "maxMarks": 100,
            "marks": 96
          },
          {
            "id": "01a2a70f-7703-7b40-b772-7d5215978153",
            "code": "ENG",
            "name": "English",
            "maxMarks": 100,
            "marks": 91
          },
          {
            "id": "01a2a70f-7703-7b40-b772-7d7e9129abf7",
            "code": "M1A",
            "name": "Maths 1A",
            "maxMarks": 75,
            "marks": 74
          }
        ],
        "total": 448,
        "maxTotal": 470,
        "percentage": 95.32,
        "grade": null,
        "result": "PASS",
        "rank": null,
        "categoryRank": null,
        "category": null,
        "examMode": null,
        "note": null
      }
    ],
    "overall": null
  },
  "attendance": {
    "months": [
      {
        "month": "2026-12",
        "marked": 3,
        "present": 2,
        "absent": 1,
        "late": 0
      }
    ],
    "marked": 3,
    "present": 2,
    "absent": 1,
    "late": 0,
    "percentage": 66.7
  }
}
```

</details>

<details><summary><code>GET /api/v1/progress-reports/{studentId}/pdf</code></summary>

Request: `GET /api/v1/progress-reports/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/pdf?from=2026-06-01&to=2027-03-31`

Response `200`:

A file: `application/pdf`, 4237 bytes, `attachment; filename*=UTF-8''SVJC_26_0001%20progress%20report.pdf`.

</details>

<details><summary><code>GET /api/v1/progress-reports</code></summary>

Request: `GET /api/v1/progress-reports?sectionId=01a2a70e-736a-7fa2-9cb1-ef0c564ad105&academicYearId=01a2a70e-72ac-7ec1-8eac-dd29e17c1802&from=2026-06-01&to=2027-03-31`

Response `200`:

A file: `application/pdf`, 9379 bytes, `attachment; filename*=UTF-8''A%20progress%20reports.pdf`.

</details>

<details><summary><code>POST /api/v1/marks-report</code></summary>

Request: `POST /api/v1/marks-report`

```json
{
  "studentIds": [
    "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
    "01a2a70f-6b88-7523-8927-17264589e8c9"
  ],
  "examTypeIds": [
    "01a2a70f-7410-78b1-a078-6873ff87f993"
  ],
  "from": "2026-06-01",
  "to": "2027-03-31"
}
```

Response `200`:

```json
{
  "exams": [
    {
      "id": "01a2a70f-750f-7e30-acd5-02175708d768",
      "name": "Unit test 3 (November 2026)",
      "date": "2026-11-16",
      "type": {
        "id": "01a2a70f-7410-78b1-a078-6873ff87f993",
        "name": "Unit test",
        "code": "UT",
        "sortOrder": 1
      },
      "subjects": [
        {
          "subjectId": "01a2a70e-73ea-7430-b478-0c4205bab8a8",
          "code": "MATH1A",
          "name": "Mathematics IA",
          "maxMarks": 50
        },
        {
          "subjectId": "01a2a70e-73f1-76b0-b0f5-0d8c22779b55",
          "code": "PHY",
          "name": "Physics",
          "maxMarks": 50
        },
        {
          "subjectId": "01a2a70e-73f9-7070-bebc-f50d75568bc8",
          "code": "CHE",
          "name": "Chemistry",
          "maxMarks": 50
        }
      ],
      "classFigures": {
        "students": 2,
        "averageTotal": 149,
        "topFive": [
          157,
          141
        ]
      }
    }
  ],
  "students": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "fullName": "Aarav Reddy",
      "admissionNo": "SVJC/26/0001",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "attended": 1,
      "absent": 0,
      "results": {
        "01a2a70f-750f-7e30-acd5-02175708d768": {
          "marks": {
            "01a2a70e-73ea-7430-b478-0c4205bab8a8": {
              "status": "PRESENT",
              "marks": 44
            },
            "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": {
              "status": "PRESENT",
              "marks": 29
            },
            "01a2a70e-73f9-7070-bebc-f50d75568bc8": {
              "status": "PRESENT",
              "marks": 47
            },
            "01a2a70e-73fe-72e2-b418-7b57909a12af": {
              "status": "PRESENT",
              "marks": 37
            }
          },
          "subjectRanks": {
            "01a2a70e-73ea-7430-b478-0c4205bab8a8": 1,
            "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": 2,
            "01a2a70e-73f9-7070-bebc-f50d75568bc8": 1,
            "01a2a70e-73fe-72e2-b418-7b57909a12af": 2
          },
          "total": 157,
          "maxTotal": 200,
          "percentage": 78.5,
          "result": "PASS",
          "rank": 1,
          "attended": true
        }
      }
    },
    {
      "id": "01a2a70f-6b88-7523-8927-17264589e8c9",
      "fullName": "Bhavya Sharma",
      "admissionNo": "SVJC/26/0002",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "attended": 1,
      "absent": 0,
      "results": {
        "01a2a70f-750f-7e30-acd5-02175708d768": {
          "marks": {
            "01a2a70e-73ea-7430-b478-0c4205bab8a8": {
              "status": "PRESENT",
              "marks": 38
            },
            "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": {
              "status": "PRESENT",
              "marks": 44
            },
            "01a2a70e-73f9-7070-bebc-f50d75568bc8": {
              "status": "PRESENT",
              "marks": 29
            },
            "01a2a70e-73fe-72e2-b418-7b57909a12af": {
              "status": "PRESENT",
              "marks": 30
            }
          },
          "subjectRanks": {
            "01a2a70e-73ea-7430-b478-0c4205bab8a8": 2,
            "01a2a70e-73f1-76b0-b0f5-0d8c22779b55": 1,
            "01a2a70e-73f9-7070-bebc-f50d75568bc8": 2,
            "01a2a70e-73fe-72e2-b418-7b57909a12af": 4
          },
          "total": 141,
          "maxTotal": 200,
          "percentage": 70.5,
          "result": "PASS",
          "rank": 2,
          "attended": true
        }
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/public-exam-types</code></summary>

Request: `POST /api/v1/public-exam-types`

```json
{
  "name": "Science Olympiad",
  "code": "OLY",
  "stage": "ENTRANCE",
  "papers": [
    {
      "code": "SCI",
      "name": "Science",
      "maxMarks": 60
    }
  ]
}
```

Response `201`:

```json
{
  "id": "01a2a70f-772a-70f1-ab39-532e9bc24901"
}
```

</details>

<details><summary><code>PATCH /api/v1/public-exam-types/{id}</code></summary>

Request: `PATCH /api/v1/public-exam-types/01a2a70f-772a-70f1-ab39-532e9bc24901`

```json
{
  "name": "National Science Olympiad"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-772a-70f1-ab39-532e9bc24901"
}
```

</details>

<details><summary><code>DELETE /api/v1/public-exam-types/{id}</code></summary>

Request: `DELETE /api/v1/public-exam-types/01a2a70f-772a-70f1-ab39-532e9bc24901`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>DELETE /api/v1/public-exam-results/{id}</code></summary>

Request: `DELETE /api/v1/public-exam-results/01a2a70f-7753-72b2-abd7-1bd9e9c067e9`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

## 12. Parents and students in the portal

**Staff give the login; parents and students use it.** Staff give a parent or student a login from the student’s record. They then see only their own children or themselves: details, attendance, locked exams and documents.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/students/{id}/portal-access` | Give a parent or the student a portal login | Permission `students.student.update` |
| 2 | `POST` | `/api/v1/auth/login` | Log in (staff, parents, students) | Anyone (no login) |
| 3 | `POST` | `/api/v1/auth/change-password` | Change your password | Any logged-in user |
| 4 | `GET` | `/api/v1/portal/me` | Portal: who is logged in and their children | Parent or student (portal login) |
| 5 | `GET` | `/api/v1/portal/students/{id}` | Portal: a child's details | Parent or student (portal login) |
| 6 | `GET` | `/api/v1/portal/students/{id}/attendance` | Portal: a child's attendance | Parent or student (portal login) |
| 7 | `POST` | `/api/v1/portal/students/{id}/leave-requests` | Portal: request leave for a child | Parent or student (portal login) |
| 8 | `GET` | `/api/v1/portal/students/{id}/exams` | Portal: a child's locked exams | Parent or student (portal login) |
| 9 | `GET` | `/api/v1/portal/students/{id}/exams/{examId}` | Portal: a child's result in an exam | Parent or student (portal login) |
| 10 | `GET` | `/api/v1/portal/students/{id}/exams/{examId}/report-card` | Portal: a child's report card (PDF) | Parent or student (portal login) |
| 11 | `GET` | `/api/v1/portal/students/{id}/documents` | Portal: a child's documents | Parent or student (portal login) |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/portal/students/{id}/exams/{examId}/consolidated-report-card` | Portal: consolidated report card (PDF) | Parent or student (portal login) |
| `GET` | `/api/v1/portal/students/{id}/documents/{docId}/file` | Portal: download a child's document | Parent or student (portal login) |
| `DELETE` | `/api/v1/students/{id}/portal-access/{userId}` | Remove a portal login | Permission `students.student.update` |

<details><summary><code>POST /api/v1/students/{id}/portal-access</code></summary>

Request: `POST /api/v1/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/portal-access`

```json
{
  "for": "GUARDIAN",
  "guardianId": "01a2a70f-6b5d-7470-9df4-caa5dec464cd",
  "email": "srinivas.reddy@example.com",
  "password": "Parent@123"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-6dcf-71e3-953e-019121ccce63",
  "name": "Srinivas Reddy",
  "email": "srinivas.reddy@example.com",
  "kind": "PARENT",
  "status": "ACTIVE"
}
```

</details>

<details><summary><code>GET /api/v1/portal/me</code></summary>

Request: `GET /api/v1/portal/me`

Response `200`:

```json
{
  "name": "Srinivas Reddy",
  "kind": "parent",
  "attendance": true,
  "results": true,
  "students": [
    {
      "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
      "fullName": "Aarav Reddy",
      "surname": "Reddy",
      "admissionNo": "SVJC/26/0001",
      "dateOfBirth": "2010-03-15T00:00:00.000Z",
      "status": "ACTIVE",
      "organization": {
        "name": "Sri Vidya Junior College"
      },
      "branch": {
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": "2026-27",
        "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
        "rollNo": "101"
      }
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}</code></summary>

Request: `GET /api/v1/portal/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c`

Response `200`:

```json
{
  "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "fullName": "Aarav Reddy",
  "surname": "Reddy",
  "admissionNo": "SVJC/26/0001",
  "dateOfBirth": "2010-03-15T00:00:00.000Z",
  "status": "ACTIVE",
  "guardians": [
    {
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "fullName": "Srinivas Reddy",
        "phone": "9000000001"
      }
    }
  ],
  "organization": {
    "name": "Sri Vidya Junior College"
  },
  "branch": {
    "name": "KPHB Campus"
  },
  "placement": {
    "academicYear": "2026-27",
    "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "rollNo": "101"
  }
}
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/attendance</code></summary>

Request: `GET /api/v1/portal/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/attendance?from=2026-12-01&to=2026-12-24`

Response `200`:

```json
{
  "from": "2026-12-01",
  "to": "2026-12-24",
  "counts": {
    "PRESENT": 2,
    "ABSENT": 1,
    "LATE": 0,
    "HALF_DAY": 0,
    "ON_LEAVE": 0
  },
  "percentage": 66.7,
  "days": [
    {
      "date": "2026-12-24",
      "status": "PRESENT",
      "remark": null,
      "inTime": null,
      "source": "MANUAL"
    },
    {
      "date": "2026-12-23",
      "status": "ABSENT",
      "remark": null,
      "inTime": null,
      "source": "MANUAL"
    },
    {
      "date": "2026-12-21",
      "status": "PRESENT",
      "remark": null,
      "inTime": null,
      "source": "IMPORT"
    }
  ],
  "leave": [],
  "alerts": []
}
```

</details>

<details><summary><code>POST /api/v1/portal/students/{id}/leave-requests</code></summary>

Request: `POST /api/v1/portal/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/leave-requests`

```json
{
  "fromDate": "2027-01-04",
  "toDate": "2027-01-04",
  "reason": "Family function"
}
```

Response `201`:

```json
{
  "id": "01a2a70f-79d3-7d12-a9df-d658c4654a54",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "person": "STUDENT",
  "studentId": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
  "userId": null,
  "personName": "Aarav Reddy",
  "fromDate": "2027-01-04",
  "toDate": "2027-01-04",
  "halfDay": false,
  "reason": "Family function",
  "status": "PENDING",
  "requestedByName": "Srinivas Reddy",
  "decidedByName": null,
  "decidedAt": null,
  "decisionNote": null,
  "createdAt": "2026-12-24T07:58:59.027Z"
}
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/exams</code></summary>

Request: `GET /api/v1/portal/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/exams`

Response `200`:

```json
[
  {
    "exam": {
      "id": "01a2a70f-750f-7e30-acd5-02175708d768",
      "name": "Unit test 3 (November 2026)",
      "examType": "Unit test",
      "startsOn": "2026-11-16",
      "endsOn": "2026-11-19",
      "consolidated": false
    },
    "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "total": 157,
    "maxTotal": 200,
    "percentage": 78.5,
    "result": "PASS",
    "grade": "B1",
    "gpa": 8,
    "sectionRank": 1
  }
]
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/exams/{examId}</code></summary>

Request: `GET /api/v1/portal/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/exams/01a2a70f-750f-7e30-acd5-02175708d768`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a70f-750f-7e30-acd5-02175708d768",
    "name": "Unit test 3 (November 2026)",
    "examType": "Unit test",
    "startsOn": "2026-11-16",
    "endsOn": "2026-11-19",
    "consolidated": false
  },
  "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
  "subjects": [
    {
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "status": "PRESENT",
      "marks": 44,
      "failed": false,
      "grade": "A2"
    },
    {
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "status": "PRESENT",
      "marks": 29,
      "failed": false,
      "grade": "C"
    },
    {
      "code": "CHE",
      "name": "Chemistry",
      "maxMarks": 50,
      "passMarks": 18,
      "status": "PRESENT",
      "marks": 47,
      "failed": false,
      "grade": "A1"
    }
  ],
  "total": 157,
  "maxTotal": 200,
  "percentage": 78.5,
  "result": "PASS",
  "grade": "B1",
  "gpa": 8,
  "sectionRank": 1
}
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/exams/{examId}/report-card</code></summary>

Request: `GET /api/v1/portal/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/exams/01a2a70f-750f-7e30-acd5-02175708d768/report-card`

Response `200`:

A file: `application/pdf`, 2931 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20SVJC_26_0001%20report%20card.pdf`.

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/documents</code></summary>

Request: `GET /api/v1/portal/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/documents`

Response `200`:

```json
[
  {
    "id": "01a2a70f-6d32-7231-88bf-7ba9e4c4f58f",
    "status": "VERIFIED",
    "note": "Original seen",
    "uploadedByName": "Lakshmi Prasad",
    "verifiedByName": "Lakshmi Prasad",
    "verifiedAt": "2026-12-24T07:58:55.827Z",
    "createdAt": "2026-12-24T07:58:55.795Z",
    "documentType": {
      "id": "01a2a70f-6b1e-7202-8eea-415fe7d5371f",
      "name": "Transfer certificate",
      "visibleInPortal": true
    },
    "file": {
      "id": "01a2a70f-6d2f-70e1-900b-373cf0f2b563",
      "originalName": "transfer-certificate.pdf",
      "mimeType": "application/pdf",
      "sizeBytes": 125
    }
  }
]
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/exams/{examId}/consolidated-report-card</code></summary>

Request: `GET /api/v1/portal/students/01a2a70e-6b63-7c40-a9c3-46c8b141da00/exams/01a2a70e-6c45-7281-813f-813ef8901968/consolidated-report-card`

Response `200`:

A file: `application/pdf`, 2449 bytes, `attachment; filename*=UTF-8''Half-yearly%20LF-101%20report%20card.pdf`.

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/documents/{docId}/file</code></summary>

Request: `GET /api/v1/portal/students/01a2a70f-6b5a-70d3-86db-e911ca51ef7c/documents/01a2a70f-6d32-7231-88bf-7ba9e4c4f58f/file`

Response `200`:

A file: `application/pdf`, 125 bytes, `attachment; filename*=UTF-8''transfer-certificate.pdf`.

</details>

<details><summary><code>DELETE /api/v1/students/{id}/portal-access/{userId}</code></summary>

Request: `DELETE /api/v1/students/01a2a70f-6b88-7523-8927-17264589e8c9/portal-access/01a2a70f-6e22-7711-a9c0-3372602824c8`

Response `200`:

```json
{
  "removed": true
}
```

</details>

## 13. Move to the next year

**Organization admin or principal.** Create the next year and the section students move to (the live server mode fills in 2027-28 and a senior section), preview where each section goes, promote, and undo if it was wrong. Students who leave are marked as left and can be re-admitted.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/academic-years` | Create an academic year | Permission `academic.year.create` |
| 2 | `POST` | `/api/v1/branches/{id}/sections` | Add a section at a branch | Permission `academic.structure.create` |
| 3 | `GET` | `/api/v1/promotions/preview` | Preview a promotion to the next year | Permission `students.enrolment.promote` |
| 4 | `POST` | `/api/v1/promotions` | Promote students to the next year | Permission `students.enrolment.promote` |
| 5 | `GET` | `/api/v1/promotions` | List promotions | Permission `students.enrolment.promote` |
| 6 | `POST` | `/api/v1/promotions/{id}/undo` | Undo a promotion | Permission `students.enrolment.promote` |

**More in this flow**

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `POST` | `/api/v1/students/{id}/leave` | Record that a student left (transferred, discontinued, completed) | Permission `students.student.update` |
| `POST` | `/api/v1/students/{id}/readmit` | Readmit a student who left | Permission `students.student.update` |

<details><summary><code>GET /api/v1/promotions/preview</code></summary>

Request: `GET /api/v1/promotions/preview?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f&fromYearId=01a2a70e-72ac-7ec1-8eac-dd29e17c1802&toYearId=01a2a70e-72b8-7b13-8bdd-af498f4efeea`

Response `200`:

```json
{
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus"
  },
  "fromYear": {
    "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
    "name": "2026-27"
  },
  "toYear": {
    "id": "01a2a70e-72b8-7b13-8bdd-af498f4efeea",
    "name": "2027-28 (planned)"
  },
  "rows": [
    {
      "from": {
        "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "suggestion": {
        "kind": "section",
        "sectionId": "01a2a70e-73ab-7710-ab56-886ffc5912b7"
      },
      "nextPlace": {
        "id": "01a2a70e-72fb-77a0-a6ea-ddd051f11a2c",
        "label": "Senior (2nd Year) › MPC › Regular (IPE)"
      },
      "yearClassId": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
      "nextYearClassId": "01a2a70e-66d4-7e31-9629-829559c4fe51",
      "section": {
        "name": "A",
        "code": "A"
      },
      "students": [
        {
          "id": "01a2a70f-6b5a-70d3-86db-e911ca51ef7c",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "rollNo": "101"
        },
        {
          "id": "01a2a70f-6b88-7523-8927-17264589e8c9",
          "fullName": "Bhavya Sharma",
          "admissionNo": "SVJC/26/0002",
          "rollNo": null
        }
      ],
      "alreadyPlaced": 0
    },
    {
      "from": {
        "id": "01a2a70e-737a-7e10-afb9-492dda031cc4",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)"
      },
      "suggestion": {
        "kind": "choose"
      },
      "nextPlace": {
        "id": "01a2a70e-72fb-77a0-a6ea-ddd051f11a2c",
        "label": "Senior (2nd Year) › MPC › Regular (IPE)"
      },
      "yearClassId": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
      "nextYearClassId": "01a2a70e-66d4-7e31-9629-829559c4fe51",
      "section": {
        "name": "B (English medium)",
        "code": "B"
      },
      "students": [
        {
          "id": "01a2a70f-6cf2-7023-a749-88fd58cf758e",
          "fullName": "Gopi Krishna",
          "admissionNo": "SVJC/26/0007",
          "rollNo": "21"
        },
        {
          "id": "01a2a70f-6bb8-7110-9250-f747dfebb0ec",
          "fullName": "Charan Naidu",
          "admissionNo": "SVJC/26/0003",
          "rollNo": "30"
        }
      ],
      "alreadyPlaced": 0
    }
  ],
  "sections": [
    {
      "id": "01a2a70e-738b-7631-8108-c74410c4487f",
      "label": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "yearClassId": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
      "yearLabel": "Junior (1st Year)"
    },
    {
      "id": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "yearClassId": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
      "yearLabel": "Junior (1st Year)"
    },
    {
      "id": "01a2a70e-737a-7e10-afb9-492dda031cc4",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "yearClassId": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
      "yearLabel": "Junior (1st Year)"
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/promotions</code></summary>

Request: `POST /api/v1/promotions`

```json
{
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "fromYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
  "toYearId": "01a2a70e-72b8-7b13-8bdd-af498f4efeea",
  "mapping": [
    {
      "fromSectionId": "01a2a70e-736a-7fa2-9cb1-ef0c564ad105",
      "toSectionId": "01a2a70e-73ab-7710-ab56-886ffc5912b7"
    }
  ],
  "keepRollNumbers": true
}
```

Response `200`:

```json
{
  "promoted": 2,
  "completed": 0,
  "runId": "01a2a70f-7a6d-7033-bfb2-4dc91e0cf271"
}
```

</details>

<details><summary><code>GET /api/v1/promotions</code></summary>

Request: `GET /api/v1/promotions?branchId=01a2a70e-66dc-7f33-9a09-becc7764fe6f`

Response `200`:

```json
[
  {
    "id": "01a2a70f-7a6d-7033-bfb2-4dc91e0cf271",
    "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
    "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "fromYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
    "toYearId": "01a2a70e-72b8-7b13-8bdd-af498f4efeea",
    "promoted": 2,
    "completed": 0,
    "createdBy": "01a2a70e-66be-7872-bb69-39d52f461142",
    "createdAt": "2026-12-24T07:58:59.181Z",
    "undoneAt": null,
    "undoneBy": null,
    "students": 2,
    "fromYear": "2026-27",
    "toYear": "2027-28 (planned)"
  }
]
```

</details>

<details><summary><code>POST /api/v1/promotions/{id}/undo</code></summary>

Request: `POST /api/v1/promotions/01a2a70f-7a6d-7033-bfb2-4dc91e0cf271/undo`

Response `200`:

```json
{
  "undone": 2
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/leave</code></summary>

Request: `POST /api/v1/students/01a2a70f-6c11-7a42-9b45-e4556fdc1189/leave`

```json
{
  "status": "TRANSFERRED",
  "effectiveOn": "2026-08-31",
  "reason": "Moved to Vijayawada",
  "destination": "Vijayawada"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "admissionNo": "SVJC/26/0005",
  "admissionDate": "2026-06-10T00:00:00.000Z",
  "fullName": "Eshwar Varma",
  "surname": "Varma",
  "dateOfBirth": "2010-03-15T00:00:00.000Z",
  "gender": "MALE",
  "bloodGroup": "B+",
  "phone": "9000000005",
  "alternatePhone": null,
  "email": null,
  "address": "Plot 12, KPHB Colony, Hyderabad",
  "permanentAddress": null,
  "area": null,
  "aadhaar": null,
  "category": "BC_B",
  "subCaste": null,
  "residence": "DAY_SCHOLAR",
  "busFacility": false,
  "pickupPoint": null,
  "previousInstitution": null,
  "previousBoard": "SSC",
  "hallTicketNo": null,
  "previousPercentage": "92.5",
  "previousGrade": null,
  "admissionTestNo": null,
  "admissionTestMarks": null,
  "medicalCondition": null,
  "remarks": null,
  "topRanker": false,
  "learnerLevel": null,
  "importRunId": null,
  "importRow": null,
  "status": "TRANSFERRED",
  "createdAt": "2026-12-24T07:58:55.505Z",
  "updatedAt": "2026-12-24T07:58:56.133Z",
  "guardians": [
    {
      "id": "01a2a70f-6c15-7b21-a16c-ecd53482ea94",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "guardianId": "01a2a70f-6c13-7662-92d7-a0cfc52d82e4",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a70f-6c13-7662-92d7-a0cfc52d82e4",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "fullName": "Krishna Varma",
        "phone": "9000000005",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T07:58:55.508Z",
        "updatedAt": "2026-12-24T07:58:55.508Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a70f-6c11-7a42-9b45-e47af6496499",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "classId": "01a2a70e-738b-7631-8108-c74410c4487f",
      "rollNo": null,
      "status": "LEFT",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-08-31T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-24T07:58:55.505Z",
      "updatedAt": "2026-12-24T07:58:56.133Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a70e-7317-75b1-b3e1-0c041ba0d362",
          "name": "IIT-JEE Integrated",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a70f-6e86-7200-8aa2-16809f0771a1",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "fromStatus": "ACTIVE",
      "toStatus": "TRANSFERRED",
      "effectiveOn": "2026-08-31T00:00:00.000Z",
      "reason": "Moved to Vijayawada",
      "destination": "Vijayawada",
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:56.134Z"
    },
    {
      "id": "01a2a70f-6c11-7a42-9b45-e46758cc091a",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:55.505Z"
    }
  ],
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/readmit</code></summary>

Request: `POST /api/v1/students/01a2a70f-6c11-7a42-9b45-e4556fdc1189/readmit`

```json
{
  "effectiveOn": "2026-09-15",
  "reason": "Came back"
}
```

Response `200`:

```json
{
  "id": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
  "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
  "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
  "admissionNo": "SVJC/26/0005",
  "admissionDate": "2026-06-10T00:00:00.000Z",
  "fullName": "Eshwar Varma",
  "surname": "Varma",
  "dateOfBirth": "2010-03-15T00:00:00.000Z",
  "gender": "MALE",
  "bloodGroup": "B+",
  "phone": "9000000005",
  "alternatePhone": null,
  "email": null,
  "address": "Plot 12, KPHB Colony, Hyderabad",
  "permanentAddress": null,
  "area": null,
  "aadhaar": null,
  "category": "BC_B",
  "subCaste": null,
  "residence": "DAY_SCHOLAR",
  "busFacility": false,
  "pickupPoint": null,
  "previousInstitution": null,
  "previousBoard": "SSC",
  "hallTicketNo": null,
  "previousPercentage": "92.5",
  "previousGrade": null,
  "admissionTestNo": null,
  "admissionTestMarks": null,
  "medicalCondition": null,
  "remarks": null,
  "topRanker": false,
  "learnerLevel": null,
  "importRunId": null,
  "importRow": null,
  "status": "ACTIVE",
  "createdAt": "2026-12-24T07:58:55.505Z",
  "updatedAt": "2026-12-24T07:58:56.159Z",
  "guardians": [
    {
      "id": "01a2a70f-6c15-7b21-a16c-ecd53482ea94",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "guardianId": "01a2a70f-6c13-7662-92d7-a0cfc52d82e4",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a70f-6c13-7662-92d7-a0cfc52d82e4",
        "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
        "fullName": "Krishna Varma",
        "phone": "9000000005",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T07:58:55.508Z",
        "updatedAt": "2026-12-24T07:58:55.508Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a70f-6c11-7a42-9b45-e47af6496499",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "academicYearId": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
      "branchId": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
      "classId": "01a2a70e-738b-7631-8108-c74410c4487f",
      "rollNo": null,
      "status": "LEFT",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-08-31T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-24T07:58:55.505Z",
      "updatedAt": "2026-12-24T07:58:56.133Z",
      "academicYear": {
        "id": "01a2a70e-72ac-7ec1-8eac-dd29e17c1802",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "path": [
        {
          "id": "01a2a70e-66d2-7ae2-967a-f628a7ff9aa4",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a70e-72f6-7382-b760-3e1b68397610",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a70e-7317-75b1-b3e1-0c041ba0d362",
          "name": "IIT-JEE Integrated",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a70f-6ea0-7ab3-8a41-2ed10bedf1a9",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "fromStatus": "TRANSFERRED",
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-09-15T00:00:00.000Z",
      "reason": "Came back",
      "destination": null,
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:56.161Z"
    },
    {
      "id": "01a2a70f-6e86-7200-8aa2-16809f0771a1",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "fromStatus": "ACTIVE",
      "toStatus": "TRANSFERRED",
      "effectiveOn": "2026-08-31T00:00:00.000Z",
      "reason": "Moved to Vijayawada",
      "destination": "Vijayawada",
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:56.134Z"
    },
    {
      "id": "01a2a70f-6c11-7a42-9b45-e46758cc091a",
      "organizationId": "01a2a70e-6650-7fd0-81e2-5da349bc8595",
      "studentId": "01a2a70f-6c11-7a42-9b45-e4556fdc1189",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a70e-66be-7872-bb69-39d52f461142",
      "changedAt": "2026-12-24T07:58:55.505Z"
    }
  ],
  "branch": {
    "id": "01a2a70e-66dc-7f33-9a09-becc7764fe6f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

## How these files are made

1. Start the stack on **empty** sample databases (never on real data), e.g. with `DATABASE_URL=postgres://edu_app:edu_app@localhost:5432/edusamples` and `DIRECT_DATABASE_URL=postgres://edu_owner:edu_owner@localhost:5432/edusamples`: create the `edusamples_*` databases, then `npm run db:migrate && npm run db:seed && npm run build && npm start`.
2. `node scripts/api-samples.mjs` walks through a whole story (organizations, structure, staff, students, attendance, exams, the parent portal) and saves every exchange in `docs/api/samples.json`.
3. `node scripts/api-collection.mjs` joins the gateway's OpenAPI document, the controllers' access rules and the samples into the files here, in the order of `scripts/api-flows.mjs` (add a new endpoint there and in `scripts/api-summaries.txt`).
