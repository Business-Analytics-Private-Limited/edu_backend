# EduPlatform API reference

Every endpoint of the API in the order people use it, who may call it, and a real sample response. The same list is in
a playground and two files you can import:

- **Playground**: http://localhost:3000/api/playground while the backend runs. The side menu holds the flows (main headers) with their steps and other endpoints (sub headers). Log in once with the card on top: the bearer token goes with every request. Switch to *Recorded* to read the sample answers without sending anything.
- [`EduPlatform.postman_collection.json`](EduPlatform.postman_collection.json): **Postman** → Import. Set `baseUrl`, run *Log in*, and the token is used by every request. Folders follow the flows below; each request has its sample response saved as an example.
- [`openapi.json`](openapi.json): **Swagger / OpenAPI 3**. Open it in https://editor.swagger.io, import it into Postman or Insomnia, or generate a client. The running gateway serves the same document (without the examples) at http://localhost:3000/api/docs.

All calls go to the gateway (`http://localhost:3000`). Send `Authorization: Bearer <accessToken>` from a login. Errors look like
`{ "statusCode": 403, "message": "You don't have permission to do this", "error": "Forbidden" }`.
Ids are UUIDv7, dates are `YYYY-MM-DD`, times are ISO 8601 in UTC. Lists in the samples are cut to three rows.

**243 endpoints** in 13 flows. To record the samples again: see [How these files are made](#how-these-files-are-made).

## Contents

1. [Set up an organization](#1-set-up-an-organization) (24): Super admin
2. [Log in and see who you are](#2-log-in-and-see-who-you-are) (9): Everyone
3. [Build the academic year](#3-build-the-academic-year) (36): Organization admin
4. [Add staff and roles](#4-add-staff-and-roles) (23): Organization admin
5. [Admit students](#5-admit-students) (26): Organization or branch admin, DTP operator
6. [Mark daily attendance](#6-mark-daily-attendance) (25): Faculty, branch admin
7. [Staff check-in and leave](#7-staff-check-in-and-leave) (16): Staff, branch admin
8. [Connect a biometric device](#8-connect-a-biometric-device) (17): Branch admin, the device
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
    "id": "01a2a718-9f2f-7fd3-a76a-a59bfa8ce374",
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
  "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
  "createdAt": "2026-12-24T08:09:05.086Z",
  "updatedAt": "2026-12-24T08:09:05.086Z",
  "admin": {
    "id": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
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

Request: `PUT /api/v1/super-admin/organizations/01a2a718-b93d-7713-8f7c-44f221b44b8c/modules/academic`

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

Request: `GET /api/v1/super-admin/organizations/01a2a718-b93d-7713-8f7c-44f221b44b8c`

Response `200`:

```json
{
  "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
  "createdAt": "2026-12-24T08:09:05.086Z",
  "updatedAt": "2026-12-24T08:09:05.314Z",
  "_count": {
    "users": 1,
    "branches": 2,
    "roles": 9,
    "classes": 3
  },
  "admins": [
    {
      "id": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "name": "Lakshmi Prasad",
      "email": "admin@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null
    }
  ],
  "branches": [
    {
      "id": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
      "name": "Ameerpet Campus",
      "code": "AMP",
      "status": "ACTIVE"
    },
    {
      "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
      "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
      "createdAt": "2026-12-24T08:09:05.086Z",
      "updatedAt": "2026-12-24T08:09:05.086Z",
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

Request: `PATCH /api/v1/super-admin/organizations/01a2a718-b93d-7713-8f7c-44f221b44b8c`

```json
{
  "contactPhone": "9848012399"
}
```

Response `200`:

```json
{
  "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
  "createdAt": "2026-12-24T08:09:05.086Z",
  "updatedAt": "2026-12-24T08:09:05.314Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a718-b93d-7713-8f7c-44f221b44b8c/branches`

```json
{
  "name": "Dilsukhnagar Campus",
  "code": "DSNR"
}
```

Response `201`:

```json
{
  "id": "01a2a718-ba31-7781-9819-2a7684cd88d8",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T08:09:05.329Z",
  "updatedAt": "2026-12-24T08:09:05.329Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches/{branchId}/deactivate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a718-b93d-7713-8f7c-44f221b44b8c/branches/01a2a718-ba31-7781-9819-2a7684cd88d8/deactivate`

Response `200`:

```json
{
  "id": "01a2a718-ba31-7781-9819-2a7684cd88d8",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "INACTIVE",
  "createdAt": "2026-12-24T08:09:05.329Z",
  "updatedAt": "2026-12-24T08:09:05.353Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches/{branchId}/activate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a718-b93d-7713-8f7c-44f221b44b8c/branches/01a2a718-ba31-7781-9819-2a7684cd88d8/activate`

Response `200`:

```json
{
  "id": "01a2a718-ba31-7781-9819-2a7684cd88d8",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T08:09:05.329Z",
  "updatedAt": "2026-12-24T08:09:05.361Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/super-admin/organizations/{id}/branches/{branchId}</code></summary>

Request: `DELETE /api/v1/super-admin/organizations/01a2a718-b93d-7713-8f7c-44f221b44b8c/branches/01a2a718-ba31-7781-9819-2a7684cd88d8`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/suspend</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a718-ba7f-7810-a1af-e68e35811399/suspend`

Response `200`:

```json
{
  "id": "01a2a718-ba7f-7810-a1af-e68e35811399",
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
  "createdAt": "2026-12-24T08:09:05.408Z",
  "updatedAt": "2026-12-24T08:09:07.073Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/activate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a718-ba7f-7810-a1af-e68e35811399/activate`

Response `200`:

```json
{
  "id": "01a2a718-ba7f-7810-a1af-e68e35811399",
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
  "createdAt": "2026-12-24T08:09:05.408Z",
  "updatedAt": "2026-12-24T08:09:07.080Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/admins/{userId}/reset-password</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a2a718-ba7f-7810-a1af-e68e35811399/admins/01a2a718-bae0-7062-aeef-5ff2aeda23cf/reset-password`

Response `200`:

```json
{
  "user": {
    "id": "01a2a718-bae0-7062-aeef-5ff2aeda23cf",
    "name": "Mary Joseph",
    "email": "admin@littleflower.example"
  },
  "temporaryPassword": "B7b2-q5US-NDH3"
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
    "updatedAt": "2026-12-24T08:08:59.653Z",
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
    "updatedAt": "2026-12-24T08:08:59.657Z",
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
    "updatedAt": "2026-12-24T08:08:59.659Z",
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
  "updatedAt": "2026-12-24T08:09:05.037Z",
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
  "updatedAt": "2026-12-24T08:09:05.051Z",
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
  "updatedAt": "2026-12-24T08:09:05.066Z",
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
      "id": "01a2a718-ba7f-7810-a1af-e68e35811399",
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
      "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
      "lastPunchAt": "2026-12-24T08:10:13.502Z",
      "alertsLast30Days": 0,
      "pendingLeave": 0
    },
    {
      "id": "01a2a718-bb1e-7940-a709-78b85e78646a",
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
      "id": "01a2a71a-483e-78f2-996b-46b341a138f0",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a2a718-9f2f-7fd3-a76a-a59bfa8ce374",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "login",
      "entity": "super_admin",
      "entityId": "01a2a718-9f2f-7fd3-a76a-a59bfa8ce374",
      "details": {
        "ip": "127.0.0.1"
      },
      "createdAt": "2026-12-24T08:10:47.229Z",
      "organizationName": null
    },
    {
      "id": "01a2a719-ce70-7960-b098-b7f842e47c53",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a2a718-9f2f-7fd3-a76a-a59bfa8ce374",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "two-step login on",
      "entity": "super_admin",
      "entityId": "01a2a718-9f2f-7fd3-a76a-a59bfa8ce374",
      "details": null,
      "createdAt": "2026-12-24T08:10:16.047Z",
      "organizationName": null
    },
    {
      "id": "01a2a719-ce37-7271-a60c-763d0412af91",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a2a718-9f2f-7fd3-a76a-a59bfa8ce374",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "two-step login setup",
      "entity": "super_admin",
      "entityId": "01a2a718-9f2f-7fd3-a76a-a59bfa8ce374",
      "details": null,
      "createdAt": "2026-12-24T08:10:15.991Z",
      "organizationName": null
    }
  ],
  "total": 263,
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
    "id": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
    "name": "Lakshmi Prasad",
    "email": "admin@srividya.example",
    "type": "user",
    "kind": "staff",
    "organization": {
      "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
  "id": "01a2a718-9f2f-7fd3-a76a-a59bfa8ce374",
  "name": "Super Admin",
  "email": "superadmin@eduplatform.local",
  "sessionId": "dcdd26d1-1730-43d5-8cb6-e366a7887a37",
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
  "secret": "BQMTSGCBABHSKALI",
  "otpauthUrl": "otpauth://totp/EduPlatform:superadmin%40eduplatform.local?secret=BQMTSGCBABHSKALI&period=30&digits=6&algorithm=SHA1&issuer=EduPlatform",
  "qrCode": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOQAAADkCAYAAACIV4iNAAAAAklEQVR4AewaftIAAAwWSURBVO3BQY7r2pLAQFLw/rfMvsMcHUCQXU/9kRH2D2utV7hYa73GxVrrNS7WWq9xsdZ6jYu11mtcrLVe42Kt9RoXa63XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Gh8eUvlLFScqJxUnKk9UTCp3VDyh8k0VJypPVEwqU8WJylQxqfyliicu1lqvcbHWeo2LtdZrfPiyim9S+SaVk4pJZaqYVCaVqeIOlZOKSWWquENlqphU7qiYVE5UTlS+qeKbVL7pYq31Ghdrrde4WGu9xocfU7mj4g6Vk4pJ5ZcqvqniL6ncUXFSMalMFXeofJPKHRW/dLHWeo2LtdZrXKy1XuPD/5iKOyomlaliUjlRmSruqJhUTiomlScqJpWpYlKZKk4qJpWTipOK/yUXa63XuFhrvcbFWus1PvyPUZkqpopJZaqYVE4qJpUTlZOKO1TuqJhUJpW/VDGpnFT8L7tYa73GxVrrNS7WWq/x4ccq/lLFEypTxaQyqZyoTBWTyh0Vd6icVNyhcqJyUjGpnKhMFd9U8SYXa63XuFhrvcbFWus1PnyZypuoTBUnFZPKVDGpTBWTyi+pTBV3qEwVk8pUMalMFZPKHRWTyonKVHGi8mYXa63XuFhrvcbFWus1PjxU8WYVk8pUMamcqEwVJxWTyjdV3KFyovKXKiaVqeKJiv9PLtZar3Gx1nqNi7XWa3x4SGWqmFS+qWKqeELlpGJSOVGZKk4q7lD5popJ5URlqrhD5aRiUnlC5ZsqfulirfUaF2ut17hYa72G/cMXqdxRMalMFScqU8U3qUwVJyonFZPKVPGEylRxh8oTFXeonFRMKicVk8pJxYnKScU3Xay1XuNirfUaF2ut1/jwkMpUMalMFScVk8pUcYfKVHFHxaTyTRWTyh0VJypTxaQyVTyhckfFicodKicVk8odFZPKVPHExVrrNS7WWq9xsdZ6jQ8PVdyhMlVMKlPFpPKEyjdVPKHyTRW/pHJScYfKVDFVTCpPqNxR8Zcu1lqvcbHWeo2LtdZrfPixikllUpkqJpWTiicqJpVvUjmpeEJlqrijYlKZKk4qJpWpYlK5Q2WqmFSmikllqnhC5Zcu1lqvcbHWeo2LtdZrfPiPVZxUnKhMFVPFpDKp/KWKE5Wp4gmVOyomlSdUTipOKiaVE5UnVO6o+KaLtdZrXKy1XuNirfUaH75MZap4QuUJlZOKJ1SmihOVqWKqOFG5o2JSOVE5qTipmFTuUJkqpopJZaq4Q2WqOFGZVKaKJy7WWq9xsdZ6jYu11mvYPzyg8kTFHSonFScqU8WkMlVMKicVT6hMFZPKVHGiMlXcoXJSMancUXGiMlXcofJLFd90sdZ6jYu11mtcrLVew/7hxVR+qeJE5Y6KSeWk4g6VOyomlaliUjmp+CaVqeJE5aRiUjmpOFE5qfimi7XWa1ystV7jYq31GvYPD6h8U8UdKk9U3KFyR8WJyknFpDJV/JLKScWkMlVMKlPFN6ncUXGHylTxTRdrrde4WGu9xsVa6zU+fFnFpPKEylRxUnGiMql8U8WkMlVMFd+kckfFpHJScVIxqUwVk8oTFVPFicqJylQxVfzSxVrrNS7WWq9xsdZ6DfuHH1K5o+JEZaqYVJ6omFSmikllqvgllaniCZUnKu5QmSomlaniCZU7Ku5QmSqeuFhrvcbFWus1LtZar2H/8EUqU8WJyi9VPKHyRMWk8pcqJpWTijtUTipOVKaKE5WTihOVqeJE5Y6KJy7WWq9xsdZ6jYu11mt8+DGVqeKOiidUpoo7Ku5QmVSmihOVqWJSOak4qZhUJpU7Ku5QmSomlanipOKbVKaKSeWXLtZar3Gx1nqNi7XWa9g/PKAyVUwqU8Wk8ksVb6byX6p4QmWqmFSmikllqphUpopJ5Zcq/tLFWus1LtZar3Gx1nqNDw9VTConKicVd6jcoXJScYfKVDGpnFScqEwVd6hMFZPKVDGp3KEyVZxUTCpPVNyhMlWcqEwV33Sx1nqNi7XWa1ystV7jw0Mqv6QyVdyh8oTKExUnKk+oTBUnKlPFpDJVTCpTxYnKf0llqjhROamYVKaKJy7WWq9xsdZ6jYu11mt8eKhiUpkqJpU7Kp6ouENlqvgmlaliUrmj4pdUTlSmiqniDpWp4omKb1KZKr7pYq31Ghdrrde4WGu9xoeHVKaKk4pJZVJ5omJSeULlpGJSmSq+SeWJijsqJpUTlTsqTlSmihOVX6qYVKaKJy7WWq9xsdZ6jYu11mt8+I9V3KEyVUwqd1TcoTKpTBUnFZPKVDGpPFFxojJVTCpTxaRyUvFLFZPKVDGpTBWTylQxqfzSxVrrNS7WWq9xsdZ6jQ9/TOWbVKaKE5VJ5ZtUTiqmir+kMlVMKlPFpDJVnKhMFZPKVDGpTCpTxRMqU8V/6WKt9RoXa63XuFhrvYb9wxepfFPFpDJVnKhMFb+k8kTFHSonFU+oTBUnKicVk8pUMalMFd+kckfFL12stV7jYq31Ghdrrdf48JDKVHGiMlVMKpPKVHGicofKVHGHylRxh8odKt+kclIxqZxUTCp3qEwVk8pJxRMVJyonFU9crLVe42Kt9RoXa63X+PBlKt9UMancUTGpfFPFico3VUwqJyonFZPKScUdFZPKVDGpnFR8U8Wk8l+6WGu9xsVa6zUu1lqv8eGhikllqjhRmSomlTsqJpWpYlKZVKaKE5Wp4qRiUjlROal4QmWqOFF5omJSmSomlaniCZWTikllqphUvulirfUaF2ut17hYa72G/cMDKlPFicodFZPKVDGpPFFxojJVTCpTxS+pTBWTyhMVJyp3VDyhclIxqUwVJypTxaQyVXzTxVrrNS7WWq9xsdZ6DfuHL1K5o+JE5Y6KE5WTikllqphU7qg4UTmp+CaVqWJSeaLiDpUnKiaVJypOVKaKJy7WWq9xsdZ6jYu11mt8+LGKE5WpYqp4QmWqOFE5UZkqJpWpYlKZKk4q/pLKVDGpnFScqDxRMalMKlPFN6lMFd90sdZ6jYu11mtcrLVew/7hAZU7Ku5QmSreRGWqmFROKiaVOyomlaliUpkqJpWp4pdUfqliUnmiYlKZKp64WGu9xsVa6zUu1lqvYf/wQypTxaQyVfwllZOKE5VfqphUTipOVJ6omFSmijtUTiomlaniROWk4k0u1lqvcbHWeo2LtdZrfPgylanipGJS+aaKk4pJZVKZKp6ouEPlCZWp4kRlqvilikllUrlD5aTiCZWp4psu1lqvcbHWeo2LtdZr2D98kcodFXeonFScqJxUnKhMFScqT1TcoXJSMalMFZPKExVvojJVvMnFWus1LtZar3Gx1noN+4cHVO6ouEPliYonVJ6oOFH5SxVvojJVTCpvUjGpTBVPXKy1XuNirfUaF2ut17B/+H9MZaqYVJ6omFSmihOVk4oTlaniDpWp4kTlpOIJlTsqJpWTijtU7qj4pYu11mtcrLVe42Kt9RofHlL5SxVTxaRyR8UdFZPKf0llqnii4kTlmypOVKaKSeVEZar4JpWp4omLtdZrXKy1XuNirfUaH76s4ptUTlSmijtUTipOKiaVO1Smijsq7lA5qZhUpopJZao4UXlC5Y6KX6r4pou11mtcrLVe42Kt9RoffkzljoonVL5J5aTiiYpJ5UTliYonVKaKSWWqOFE5qThRmVSeqDhRmSq+6WKt9RoXa63XuFhrvcaH/zEVk8pUMamcVEwqk8pU8UTFEyonKicVU8UTKlPFpDJVTCpTxUnFicqJyknFpDJVPHGx1nqNi7XWa1ystV7jw/8YlTsqJpVvUjmpmFSeqJhUTiomlanijopJZVI5UZkqJpUTlTsqJpUTlV+6WGu9xsVa6zUu1lqv8eHHKn6p4kRlUjmpmFROKiaVk4qTijtUJpWTipOKSWWqOFGZKiaVqeKbKiaVb6qYVL7pYq31Ghdrrde4WGu9xocvU/lLKlPFEypTxYnKVHGHyh0VJxUnKlPFpPJLFd9UMalMFXdUTCqTyi9drLVe42Kt9RoXa63XsH9Ya73CxVrrNS7WWq9xsdZ6jYu11mtcrLVe42Kt9RoXa63XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Ghdrrdf4PwMkdjBCCZ+cAAAAAElFTkSuQmCC"
}
```

</details>

<details><summary><code>GET /api/v1/auth/two-factor/pending</code></summary>

Request: `GET /api/v1/auth/two-factor/pending`

Response `200`:

```json
{
  "secret": "BQMTSGCBABHSKALI",
  "otpauthUrl": "otpauth://totp/EduPlatform:superadmin%40eduplatform.local?secret=BQMTSGCBABHSKALI&period=30&digits=6&algorithm=SHA1&issuer=EduPlatform",
  "qrCode": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOQAAADkCAYAAACIV4iNAAAAAklEQVR4AewaftIAAAwWSURBVO3BQY7r2pLAQFLw/rfMvsMcHUCQXU/9kRH2D2utV7hYa73GxVrrNS7WWq9xsdZ6jYu11mtcrLVe42Kt9RoXa63XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Gh8eUvlLFScqJxUnKk9UTCp3VDyh8k0VJypPVEwqU8WJylQxqfyliicu1lqvcbHWeo2LtdZrfPiyim9S+SaVk4pJZaqYVCaVqeIOlZOKSWWquENlqphU7qiYVE5UTlS+qeKbVL7pYq31Ghdrrde4WGu9xocfU7mj4g6Vk4pJ5ZcqvqniL6ncUXFSMalMFXeofJPKHRW/dLHWeo2LtdZrXKy1XuPD/5iKOyomlaliUjlRmSruqJhUTiomlScqJpWpYlKZKk4qJpWTipOK/yUXa63XuFhrvcbFWus1PvyPUZkqpopJZaqYVE4qJpUTlZOKO1TuqJhUJpW/VDGpnFT8L7tYa73GxVrrNS7WWq/x4ccq/lLFEypTxaQyqZyoTBWTyh0Vd6icVNyhcqJyUjGpnKhMFd9U8SYXa63XuFhrvcbFWus1PnyZypuoTBUnFZPKVDGpTBWTyi+pTBV3qEwVk8pUMalMFZPKHRWTyonKVHGi8mYXa63XuFhrvcbFWus1PjxU8WYVk8pUMamcqEwVJxWTyjdV3KFyovKXKiaVqeKJiv9PLtZar3Gx1nqNi7XWa3x4SGWqmFS+qWKqeELlpGJSOVGZKk4q7lD5popJ5URlqrhD5aRiUnlC5ZsqfulirfUaF2ut17hYa72G/cMXqdxRMalMFScqU8U3qUwVJyonFZPKVPGEylRxh8oTFXeonFRMKicVk8pJxYnKScU3Xay1XuNirfUaF2ut1/jwkMpUMalMFScVk8pUcYfKVHFHxaTyTRWTyh0VJypTxaQyVTyhckfFicodKicVk8odFZPKVPHExVrrNS7WWq9xsdZ6jQ8PVdyhMlVMKlPFpPKEyjdVPKHyTRW/pHJScYfKVDFVTCpPqNxR8Zcu1lqvcbHWeo2LtdZrfPixikllUpkqJpWTiicqJpVvUjmpeEJlqrijYlKZKk4qJpWpYlK5Q2WqmFSmikllqnhC5Zcu1lqvcbHWeo2LtdZrfPiPVZxUnKhMFVPFpDKp/KWKE5Wp4gmVOyomlSdUTipOKiaVE5UnVO6o+KaLtdZrXKy1XuNirfUaH75MZap4QuUJlZOKJ1SmihOVqWKqOFG5o2JSOVE5qTipmFTuUJkqpopJZaq4Q2WqOFGZVKaKJy7WWq9xsdZ6jYu11mvYPzyg8kTFHSonFScqU8WkMlVMKicVT6hMFZPKVHGiMlXcoXJSMancUXGiMlXcofJLFd90sdZ6jYu11mtcrLVew/7hxVR+qeJE5Y6KSeWk4g6VOyomlaliUjmp+CaVqeJE5aRiUjmpOFE5qfimi7XWa1ystV7jYq31GvYPD6h8U8UdKk9U3KFyR8WJyknFpDJV/JLKScWkMlVMKlPFN6ncUXGHylTxTRdrrde4WGu9xsVa6zU+fFnFpPKEylRxUnGiMql8U8WkMlVMFd+kckfFpHJScVIxqUwVk8oTFVPFicqJylQxVfzSxVrrNS7WWq9xsdZ6DfuHH1K5o+JEZaqYVJ6omFSmikllqvgllaniCZUnKu5QmSomlaniCZU7Ku5QmSqeuFhrvcbFWus1LtZar2H/8EUqU8WJyi9VPKHyRMWk8pcqJpWTijtUTipOVKaKE5WTihOVqeJE5Y6KJy7WWq9xsdZ6jYu11mt8+DGVqeKOiidUpoo7Ku5QmVSmihOVqWJSOak4qZhUJpU7Ku5QmSomlanipOKbVKaKSeWXLtZar3Gx1nqNi7XWa9g/PKAyVUwqU8Wk8ksVb6byX6p4QmWqmFSmikllqphUpopJ5Zcq/tLFWus1LtZar3Gx1nqNDw9VTConKicVd6jcoXJScYfKVDGpnFScqEwVd6hMFZPKVDGp3KEyVZxUTCpPVNyhMlWcqEwV33Sx1nqNi7XWa1ystV7jw0Mqv6QyVdyh8oTKExUnKk+oTBUnKlPFpDJVTCpTxYnKf0llqjhROamYVKaKJy7WWq9xsdZ6jYu11mt8eKhiUpkqJpU7Kp6ouENlqvgmlaliUrmj4pdUTlSmiqniDpWp4omKb1KZKr7pYq31Ghdrrde4WGu9xoeHVKaKk4pJZVJ5omJSeULlpGJSmSq+SeWJijsqJpUTlTsqTlSmihOVX6qYVKaKJy7WWq9xsdZ6jYu11mt8+I9V3KEyVUwqd1TcoTKpTBUnFZPKVDGpPFFxojJVTCpTxaRyUvFLFZPKVDGpTBWTylQxqfzSxVrrNS7WWq9xsdZ6jQ9/TOWbVKaKE5VJ5ZtUTiqmir+kMlVMKlPFpDJVnKhMFZPKVDGpTCpTxRMqU8V/6WKt9RoXa63XuFhrvYb9wxepfFPFpDJVnKhMFb+k8kTFHSonFU+oTBUnKicVk8pUMalMFd+kckfFL12stV7jYq31Ghdrrdf48JDKVHGiMlVMKpPKVHGicofKVHGHylRxh8odKt+kclIxqZxUTCp3qEwVk8pJxRMVJyonFU9crLVe42Kt9RoXa63X+PBlKt9UMancUTGpfFPFico3VUwqJyonFZPKScUdFZPKVDGpnFR8U8Wk8l+6WGu9xsVa6zUu1lqv8eGhikllqjhRmSomlTsqJpWpYlKZVKaKE5Wp4qRiUjlROal4QmWqOFF5omJSmSomlaniCZWTikllqphUvulirfUaF2ut17hYa72G/cMDKlPFicodFZPKVDGpPFFxojJVTCpTxS+pTBWTyhMVJyp3VDyhclIxqUwVJypTxaQyVXzTxVrrNS7WWq9xsdZ6DfuHL1K5o+JE5Y6KE5WTikllqphU7qg4UTmp+CaVqWJSeaLiDpUnKiaVJypOVKaKJy7WWq9xsdZ6jYu11mt8+LGKE5WpYqp4QmWqOFE5UZkqJpWpYlKZKk4q/pLKVDGpnFScqDxRMalMKlPFN6lMFd90sdZ6jYu11mtcrLVew/7hAZU7Ku5QmSreRGWqmFROKiaVOyomlaliUpkqJpWp4pdUfqliUnmiYlKZKp64WGu9xsVa6zUu1lqvYf/wQypTxaQyVfwllZOKE5VfqphUTipOVJ6omFSmijtUTiomlaniROWk4k0u1lqvcbHWeo2LtdZrfPgylanipGJS+aaKk4pJZVKZKp6ouEPlCZWp4kRlqvilikllUrlD5aTiCZWp4psu1lqvcbHWeo2LtdZr2D98kcodFXeonFScqJxUnKhMFScqT1TcoXJSMalMFZPKExVvojJVvMnFWus1LtZar3Gx1noN+4cHVO6ouEPliYonVJ6oOFH5SxVvojJVTCpvUjGpTBVPXKy1XuNirfUaF2ut17B/+H9MZaqYVJ6omFSmihOVk4oTlaniDpWp4kTlpOIJlTsqJpWTijtU7qj4pYu11mtcrLVe42Kt9RofHlL5SxVTxaRyR8UdFZPKf0llqnii4kTlmypOVKaKSeVEZar4JpWp4omLtdZrXKy1XuNirfUaH76s4ptUTlSmijtUTipOKiaVO1Smijsq7lA5qZhUpopJZao4UXlC5Y6KX6r4pou11mtcrLVe42Kt9RoffkzljoonVL5J5aTiiYpJ5UTliYonVKaKSWWqOFE5qThRmVSeqDhRmSq+6WKt9RoXa63XuFhrvcaH/zEVk8pUMamcVEwqk8pU8UTFEyonKicVU8UTKlPFpDJVTCpTxUnFicqJyknFpDJVPHGx1nqNi7XWa1ystV7jw/8YlTsqJpVvUjmpmFSeqJhUTiomlanijopJZVI5UZkqJpUTlTsqJpUTlV+6WGu9xsVa6zUu1lqv8eHHKn6p4kRlUjmpmFROKiaVk4qTijtUJpWTipOKSWWqOFGZKiaVqeKbKiaVb6qYVL7pYq31Ghdrrde4WGu9xocvU/lLKlPFEypTxYnKVHGHyh0VJxUnKlPFpPJLFd9UMalMFXdUTCqTyi9drLVe42Kt9RoXa63XsH9Ya73CxVrrNS7WWq9xsdZ6jYu11mtcrLVe42Kt9RoXa63XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Ghdrrdf4PwMkdjBCCZ+cAAAAAElFTkSuQmCC"
}
```

</details>

<details><summary><code>POST /api/v1/auth/two-factor/enable</code></summary>

Request: `POST /api/v1/auth/two-factor/enable`

```json
{
  "code": "475286"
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
  "code": "805128"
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
  "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "2026-27",
  "startsOn": "2026-06-01T00:00:00.000Z",
  "endsOn": "2027-03-31T00:00:00.000Z",
  "status": "PLANNED",
  "createdAt": "2026-12-24T08:09:07.911Z",
  "updatedAt": "2026-12-24T08:09:07.911Z"
}
```

</details>

<details><summary><code>POST /api/v1/academic-years/{id}/activate</code></summary>

Request: `POST /api/v1/academic-years/01a2a718-c447-7332-bd35-3235d6c0df72/activate`

Response `200`:

```json
{
  "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "2026-27",
  "startsOn": "2026-06-01T00:00:00.000Z",
  "endsOn": "2027-03-31T00:00:00.000Z",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T08:09:07.911Z",
  "updatedAt": "2026-12-24T08:09:07.917Z"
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
    "id": "01a2a718-c4ac-77e1-be3f-49aee78ebdd1",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": null,
    "parentId": "01a2a718-c48d-7311-b40e-db290b7f36a7",
    "level": 3,
    "name": "IIT-JEE Coaching",
    "code": "IIT",
    "sortOrder": 1,
    "isActive": true,
    "builtIn": false,
    "longTerm": false,
    "placeholder": false,
    "nextClassId": null,
    "createdAt": "2026-12-24T08:09:08.013Z",
    "updatedAt": "2026-12-24T08:09:08.013Z"
  },
  {
    "id": "01a2a718-c4ae-7481-b075-69d11beb6c30",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": null,
    "parentId": "01a2a718-c48f-78d2-84ef-4fc5c65b7027",
    "level": 3,
    "name": "IIT-JEE Coaching",
    "code": "IIT",
    "sortOrder": 1,
    "isActive": true,
    "builtIn": false,
    "longTerm": false,
    "placeholder": false,
    "nextClassId": null,
    "createdAt": "2026-12-24T08:09:08.015Z",
    "updatedAt": "2026-12-24T08:09:08.015Z"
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
      "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
      "nextClassId": "01a2a718-b9c4-7cb3-b3df-2ca6f01304e0",
      "createdAt": "2026-12-24T08:09:05.218Z",
      "updatedAt": "2026-12-24T08:09:05.222Z"
    },
    {
      "id": "01a2a718-b9c4-7cb3-b3df-2ca6f01304e0",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
      "createdAt": "2026-12-24T08:09:05.220Z",
      "updatedAt": "2026-12-24T08:09:05.220Z"
    },
    {
      "id": "01a2a718-b9c5-79f1-b92f-2bd846b2d83b",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
      "createdAt": "2026-12-24T08:09:05.221Z",
      "updatedAt": "2026-12-24T08:09:05.221Z"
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
    "01a2a718-b9c8-7f83-85d1-883036837c78": [
      "MPC",
      "BIPC",
      "CEC"
    ],
    "01a2a718-b9cc-7191-a2a5-6dfd94da99b6": [
      "MPC",
      "BIPC"
    ]
  },
  "sectionCounts": {
    "01a2a718-b9c2-7502-9fc1-26eb1c01f18d": 4,
    "01a2a718-b9c4-7cb3-b3df-2ca6f01304e0": 1,
    "01a2a718-b9c5-79f1-b92f-2bd846b2d83b": 0,
    "01a2a718-c48d-7311-b40e-db290b7f36a7": 3,
    "01a2a718-c48f-78d2-84ef-4fc5c65b7027": 1,
    "01a2a718-c492-7a73-9f1c-b75534753304": 1,
    "01a2a718-c495-7963-b776-5f37e60e8939": 0,
    "01a2a718-c498-7321-8711-b886435bdd3c": 0,
    "01a2a718-c49a-70b2-8f2d-40898b72e82e": 0,
    "01a2a718-c48e-70c3-b03e-980c2212fb90": 2,
    "01a2a718-c491-7040-84b4-170f557eca19": 1,
    "01a2a718-c494-7db3-90f5-87da06e9f778": 1,
    "01a2a718-c496-7e33-a30d-abac48102754": 0,
    "01a2a718-c499-71b1-a2f5-aaf3d0da7a3d": 0,
    "01a2a718-c49b-73f0-a2a8-adfbcb507618": 0,
    "01a2a718-c4ac-77e1-be3f-49aee78ebdd1": 1,
    "01a2a718-c4ae-7481-b075-69d11beb6c30": 0
  }
}
```

</details>

<details><summary><code>POST /api/v1/branches/{id}/sections</code></summary>

Request: `POST /api/v1/branches/01a2a718-b9c8-7f83-85d1-883036837c78/sections`

```json
{
  "parentId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
  "name": "A",
  "code": "A"
}
```

Response `201`:

```json
{
  "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "parentId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
  "level": 4,
  "name": "A",
  "code": "A",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T08:09:08.091Z",
  "updatedAt": "2026-12-24T08:09:08.091Z"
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
  "id": "01a2a718-c566-7d40-adcf-b65cd871d382",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Mathematics IA",
  "code": "MATH1A",
  "isActive": true,
  "createdAt": "2026-12-24T08:09:08.199Z",
  "updatedAt": "2026-12-24T08:09:08.199Z"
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

Request: `PUT /api/v1/classes/01a2a718-c48e-70c3-b03e-980c2212fb90/subjects`

```json
{
  "subjectIds": [
    "01a2a718-c566-7d40-adcf-b65cd871d382",
    "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
    "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
    "01a2a718-c573-7ca3-a120-5cbe2705e60f"
  ]
}
```

Response `200`:

```json
[
  {
    "id": "01a2a718-c566-7d40-adcf-b65cd871d382",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Mathematics IA",
    "code": "MATH1A",
    "isActive": true,
    "createdAt": "2026-12-24T08:09:08.199Z",
    "updatedAt": "2026-12-24T08:09:08.199Z"
  },
  {
    "id": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Physics",
    "code": "PHY",
    "isActive": true,
    "createdAt": "2026-12-24T08:09:08.203Z",
    "updatedAt": "2026-12-24T08:09:08.203Z"
  },
  {
    "id": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Chemistry",
    "code": "CHE",
    "isActive": true,
    "createdAt": "2026-12-24T08:09:08.207Z",
    "updatedAt": "2026-12-24T08:09:08.207Z"
  }
]
```

</details>

<details><summary><code>POST /api/v1/subjects/{id}/chapters</code></summary>

Request: `POST /api/v1/subjects/01a2a718-c566-7d40-adcf-b65cd871d382/chapters`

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
  "id": "01a2a718-c5d7-7402-b593-c0fa68af1e63",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": null,
  "name": "Sankranti",
  "startsOn": "2027-01-13T00:00:00.000Z",
  "endsOn": "2027-01-16T00:00:00.000Z",
  "createdAt": "2026-12-24T08:09:08.311Z",
  "updatedAt": "2026-12-24T08:09:08.311Z"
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
  "id": "01a2a718-c270-7002-82b1-1f984406d245",
  "organizationId": "01a2a718-bb1e-7940-a709-78b85e78646a",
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
  "createdAt": "2026-12-24T08:09:07.441Z",
  "updatedAt": "2026-12-24T08:09:07.441Z"
}
```

</details>

<details><summary><code>POST /api/v1/academic-structure/courses/{id}/specializations</code></summary>

Request: `POST /api/v1/academic-structure/courses/01a2a718-c284-7170-9a54-2bfc4dcc12a0/specializations`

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
  "id": "01a2a718-c291-7cd2-8841-ec3daf76d466",
  "organizationId": "01a2a718-bb1e-7940-a709-78b85e78646a",
  "branchId": null,
  "parentId": "01a2a718-c284-7170-9a54-2bfc4dcc12a0",
  "level": 2,
  "name": "Maths, Physics, Computers",
  "code": "MPCS",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T08:09:07.474Z",
  "updatedAt": "2026-12-24T08:09:07.474Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/academic-structure/programmes/{id}</code></summary>

Request: `PATCH /api/v1/academic-structure/programmes/01a2a718-c291-7cd2-8841-ec3daf76d466`

```json
{
  "name": "Maths, Physics, Computer Science"
}
```

Response `200`:

```json
{
  "id": "01a2a718-c291-7cd2-8841-ec3daf76d466",
  "organizationId": "01a2a718-bb1e-7940-a709-78b85e78646a",
  "branchId": null,
  "parentId": "01a2a718-c284-7170-9a54-2bfc4dcc12a0",
  "level": 2,
  "name": "Maths, Physics, Computer Science",
  "code": "MPCS",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T08:09:07.474Z",
  "updatedAt": "2026-12-24T08:09:07.491Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/academic-structure/programmes/{id}</code></summary>

Request: `DELETE /api/v1/academic-structure/programmes/01a2a718-c270-7002-82b1-1f984406d245`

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

Request: `PUT /api/v1/branches/01a2a718-b9cc-7191-a2a5-6dfd94da99b6/groups`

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
  "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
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
    "id": "01a2a718-c452-7180-b824-ae305fea49e0",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "2027-28 (planned)",
    "startsOn": "2027-06-01T00:00:00.000Z",
    "endsOn": "2028-03-31T00:00:00.000Z",
    "status": "PLANNED",
    "createdAt": "2026-12-24T08:09:07.923Z",
    "updatedAt": "2026-12-24T08:09:07.931Z"
  },
  {
    "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "2026-27",
    "startsOn": "2026-06-01T00:00:00.000Z",
    "endsOn": "2027-03-31T00:00:00.000Z",
    "status": "ACTIVE",
    "createdAt": "2026-12-24T08:09:07.911Z",
    "updatedAt": "2026-12-24T08:09:07.917Z"
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/academic-years/{id}</code></summary>

Request: `PATCH /api/v1/academic-years/01a2a718-c452-7180-b824-ae305fea49e0`

```json
{
  "name": "2027-28 (planned)"
}
```

Response `200`:

```json
{
  "id": "01a2a718-c452-7180-b824-ae305fea49e0",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "2027-28 (planned)",
  "startsOn": "2027-06-01T00:00:00.000Z",
  "endsOn": "2028-03-31T00:00:00.000Z",
  "status": "PLANNED",
  "createdAt": "2026-12-24T08:09:07.923Z",
  "updatedAt": "2026-12-24T08:09:07.931Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/academic-years/{id}</code></summary>

Request: `DELETE /api/v1/academic-years/01a2a718-c460-7da1-95f3-5049c457aa1d`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/branches/{id}/sections</code></summary>

Request: `GET /api/v1/branches/01a2a718-b9c8-7f83-85d1-883036837c78/sections`

Response `200`:

```json
{
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "sections": [
    {
      "id": "01a2a718-c516-79f0-9f78-ef686b13ba21",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "parentId": "01a2a718-c4ac-77e1-be3f-49aee78ebdd1",
      "level": 4,
      "name": "IIT-1",
      "code": "I1",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-24T08:09:08.119Z",
      "updatedAt": "2026-12-24T08:09:08.119Z",
      "path": "Junior (1st Year) › MPC › IIT-JEE Integrated"
    },
    {
      "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "parentId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
      "level": 4,
      "name": "A",
      "code": "A",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-24T08:09:08.091Z",
      "updatedAt": "2026-12-24T08:09:08.091Z",
      "path": "Junior (1st Year) › MPC › Regular (IPE)"
    },
    {
      "id": "01a2a718-c508-7052-b96e-a3d937e16c4a",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "parentId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
      "level": 4,
      "name": "B",
      "code": "B",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-24T08:09:08.104Z",
      "updatedAt": "2026-12-24T08:09:08.104Z",
      "path": "Junior (1st Year) › MPC › Regular (IPE)"
    }
  ]
}
```

</details>

<details><summary><code>PATCH /api/v1/classes/{id}</code></summary>

Request: `PATCH /api/v1/classes/01a2a718-c508-7052-b96e-a3d937e16c4a`

```json
{
  "name": "B (English medium)"
}
```

Response `200`:

```json
{
  "id": "01a2a718-c508-7052-b96e-a3d937e16c4a",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "parentId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
  "level": 4,
  "name": "B (English medium)",
  "code": "B",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-24T08:09:08.104Z",
  "updatedAt": "2026-12-24T08:09:08.172Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/classes/{id}</code></summary>

Request: `DELETE /api/v1/classes/01a2a718-c540-7d23-8d47-38dec4c19929`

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
    "id": "01a2a718-c577-7963-94a6-81c8aef4a97b",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Botany",
    "code": "BOT",
    "isActive": true,
    "createdAt": "2026-12-24T08:09:08.216Z",
    "updatedAt": "2026-12-24T08:09:08.216Z",
    "_count": {
      "classes": 0
    }
  },
  {
    "id": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Chemistry",
    "code": "CHE",
    "isActive": true,
    "createdAt": "2026-12-24T08:09:08.207Z",
    "updatedAt": "2026-12-24T08:09:08.207Z",
    "_count": {
      "classes": 0
    }
  },
  {
    "id": "01a2a718-c573-7ca3-a120-5cbe2705e60f",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "English (Paper I)",
    "code": "ENG",
    "isActive": true,
    "createdAt": "2026-12-24T08:09:08.212Z",
    "updatedAt": "2026-12-24T08:09:08.225Z",
    "_count": {
      "classes": 0
    }
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/subjects/{id}</code></summary>

Request: `PATCH /api/v1/subjects/01a2a718-c573-7ca3-a120-5cbe2705e60f`

```json
{
  "name": "English (Paper I)"
}
```

Response `200`:

```json
{
  "id": "01a2a718-c573-7ca3-a120-5cbe2705e60f",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "English (Paper I)",
  "code": "ENG",
  "isActive": true,
  "createdAt": "2026-12-24T08:09:08.212Z",
  "updatedAt": "2026-12-24T08:09:08.225Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/subjects/{id}</code></summary>

Request: `DELETE /api/v1/subjects/01a2a718-c57c-7a53-8fcb-8e14c73bb15e`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/classes/{id}/subjects</code></summary>

Request: `GET /api/v1/classes/01a2a718-c4fb-77a2-8c07-470694df6fb6/subjects`

Response `200`:

```json
{
  "class": {
    "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
    "name": "A",
    "code": "A",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
  },
  "path": [
    {
      "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
      "name": "Junior (1st Year)"
    },
    {
      "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
      "name": "MPC"
    },
    {
      "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
      "name": "Regular (IPE)"
    }
  ],
  "own": [],
  "inherited": [
    {
      "subject": {
        "id": "01a2a718-c566-7d40-adcf-b65cd871d382",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "name": "Mathematics IA",
        "code": "MATH1A",
        "isActive": true,
        "createdAt": "2026-12-24T08:09:08.199Z",
        "updatedAt": "2026-12-24T08:09:08.199Z"
      },
      "from": {
        "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
        "name": "Regular (IPE)"
      }
    },
    {
      "subject": {
        "id": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "name": "Physics",
        "code": "PHY",
        "isActive": true,
        "createdAt": "2026-12-24T08:09:08.203Z",
        "updatedAt": "2026-12-24T08:09:08.203Z"
      },
      "from": {
        "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
        "name": "Regular (IPE)"
      }
    },
    {
      "subject": {
        "id": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "name": "Chemistry",
        "code": "CHE",
        "isActive": true,
        "createdAt": "2026-12-24T08:09:08.207Z",
        "updatedAt": "2026-12-24T08:09:08.207Z"
      },
      "from": {
        "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
        "name": "Regular (IPE)"
      }
    }
  ],
  "available": [
    {
      "id": "01a2a718-c577-7963-94a6-81c8aef4a97b",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "name": "Botany",
      "code": "BOT",
      "isActive": true,
      "createdAt": "2026-12-24T08:09:08.216Z",
      "updatedAt": "2026-12-24T08:09:08.216Z"
    },
    {
      "id": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "name": "Chemistry",
      "code": "CHE",
      "isActive": true,
      "createdAt": "2026-12-24T08:09:08.207Z",
      "updatedAt": "2026-12-24T08:09:08.207Z"
    },
    {
      "id": "01a2a718-c573-7ca3-a120-5cbe2705e60f",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "name": "English (Paper I)",
      "code": "ENG",
      "isActive": true,
      "createdAt": "2026-12-24T08:09:08.212Z",
      "updatedAt": "2026-12-24T08:09:08.225Z"
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/subjects/{id}/chapters</code></summary>

Request: `GET /api/v1/subjects/01a2a718-c566-7d40-adcf-b65cd871d382/chapters`

Response `200`:

```json
{
  "subject": {
    "id": "01a2a718-c566-7d40-adcf-b65cd871d382",
    "code": "MATH1A",
    "name": "Mathematics IA"
  },
  "chapters": [
    {
      "id": "01a2a718-c591-7ff2-8eac-b8e973dafce4",
      "name": "Functions",
      "sortOrder": 0,
      "isActive": true
    },
    {
      "id": "01a2a718-c591-7ff2-8eac-b8f77623a44d",
      "name": "Mathematical Induction",
      "sortOrder": 1,
      "isActive": true
    },
    {
      "id": "01a2a718-c591-7ff2-8eac-b90c0cb8e0b2",
      "name": "Matrices",
      "sortOrder": 2,
      "isActive": true
    }
  ]
}
```

</details>

<details><summary><code>PUT /api/v1/subjects/{id}/chapters/order</code></summary>

Request: `PUT /api/v1/subjects/01a2a718-c566-7d40-adcf-b65cd871d382/chapters/order`

```json
{
  "chapterIds": [
    "01a2a718-c591-7ff2-8eac-b917685bc74e",
    "01a2a718-c591-7ff2-8eac-b90c0cb8e0b2",
    "01a2a718-c591-7ff2-8eac-b8f77623a44d",
    "01a2a718-c591-7ff2-8eac-b8e973dafce4"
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

Request: `PATCH /api/v1/chapters/01a2a718-c591-7ff2-8eac-b8e973dafce4`

```json
{
  "name": "Functions and Relations"
}
```

Response `200`:

```json
{
  "id": "01a2a718-c591-7ff2-8eac-b8e973dafce4",
  "name": "Functions and Relations",
  "sortOrder": 3,
  "isActive": true
}
```

</details>

<details><summary><code>DELETE /api/v1/chapters/{id}</code></summary>

Request: `DELETE /api/v1/chapters/01a2a718-c591-7ff2-8eac-b917685bc74e`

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
      "id": "01a2a718-c5d7-7402-b593-c0fa68af1e63",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "branchId": null,
      "name": "Sankranti",
      "startsOn": "2027-01-13T00:00:00.000Z",
      "endsOn": "2027-01-16T00:00:00.000Z",
      "createdAt": "2026-12-24T08:09:08.311Z",
      "updatedAt": "2026-12-24T08:09:08.311Z",
      "branch": null
    }
  ]
}
```

</details>

<details><summary><code>DELETE /api/v1/holidays/{id}</code></summary>

Request: `DELETE /api/v1/holidays/01a2a718-c5de-7920-875a-a6affb734104`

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
    "id": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Ameerpet Campus",
    "code": "AMP",
    "status": "ACTIVE",
    "createdAt": "2026-12-24T08:09:05.229Z",
    "updatedAt": "2026-12-24T08:09:05.229Z",
    "students": 0
  },
  {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "KPHB Campus",
    "code": "KPHB",
    "status": "ACTIVE",
    "createdAt": "2026-12-24T08:09:05.225Z",
    "updatedAt": "2026-12-24T08:09:05.225Z",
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
    "id": "01a2a718-b947-7963-9528-7438cea887f8",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
    "createdAt": "2026-12-24T08:09:05.096Z",
    "updatedAt": "2026-12-24T08:09:05.096Z",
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
    "id": "01a2a718-b94a-7871-952b-0a275fef5058",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
    "createdAt": "2026-12-24T08:09:05.098Z",
    "updatedAt": "2026-12-24T08:09:05.098Z",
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
    "id": "01a2a718-b94b-7ab0-9662-4e71a408264b",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
    "createdAt": "2026-12-24T08:09:05.100Z",
    "updatedAt": "2026-12-24T08:09:05.100Z",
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
      "roleId": "01a2a718-b94d-73e1-8ed5-11c37df0b264",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
    }
  ]
}
```

Response `201`:

```json
{
  "id": "01a2a718-c664-79c1-8505-d2952b40cd26",
  "name": "Ravi Kumar",
  "email": "ravi@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T08:09:08.452Z",
  "roles": [
    {
      "id": "01a2a718-c664-79c1-8505-d2bdb147516b",
      "role": {
        "id": "01a2a718-b94d-73e1-8ed5-11c37df0b264",
        "name": "Branch admin"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/roles</code></summary>

Request: `POST /api/v1/users/01a2a718-c6bc-7c50-873d-350c995acfab/roles`

```json
{
  "roleId": "01a2a718-b94f-7f10-949a-0b27feefa8d5",
  "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6"
}
```

Response `201`:

```json
{
  "id": "01a2a718-c6bc-7c50-873d-350c995acfab",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T08:09:08.540Z",
  "roles": [
    {
      "id": "01a2a718-c6bc-7c50-873d-352e5036c845",
      "role": {
        "id": "01a2a718-b951-70e2-afca-b9a81fd30791",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      }
    },
    {
      "id": "01a2a718-c7ed-7d81-98da-5dc846cbe091",
      "role": {
        "id": "01a2a718-b94f-7f10-949a-0b27feefa8d5",
        "name": "Senior faculty"
      },
      "branch": {
        "id": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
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
      "id": "01a2a718-c6bc-7c50-873d-350c995acfab",
      "name": "Jaya Sri",
      "email": "jaya@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null,
      "createdAt": "2026-12-24T08:09:08.540Z",
      "roles": [
        {
          "id": "01a2a718-c6bc-7c50-873d-352e5036c845",
          "role": {
            "id": "01a2a718-b951-70e2-afca-b9a81fd30791",
            "name": "Junior faculty"
          },
          "branch": {
            "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
            "name": "KPHB Campus"
          }
        }
      ]
    },
    {
      "id": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "name": "Lakshmi Prasad",
      "email": "admin@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": "2026-12-24T08:09:07.819Z",
      "createdAt": "2026-12-24T08:09:05.178Z",
      "roles": [
        {
          "id": "01a2a718-b99a-79d3-a454-9edaf7330bbb",
          "role": {
            "id": "01a2a718-b947-7963-9528-7438cea887f8",
            "name": "Organization admin"
          },
          "branch": null
        }
      ]
    },
    {
      "id": "01a2a718-c766-79c0-8f98-9e21d81fd9cc",
      "name": "Naveen DTP",
      "email": "naveen@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null,
      "createdAt": "2026-12-24T08:09:08.710Z",
      "roles": [
        {
          "id": "01a2a718-c766-79c0-8f98-9e42d6dd1bfd",
          "role": {
            "id": "01a2a718-b953-78e0-a906-f444dd490fae",
            "name": "DTP operator"
          },
          "branch": {
            "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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

Request: `GET /api/v1/users/01a2a718-c6bc-7c50-873d-350c995acfab`

Response `200`:

```json
{
  "id": "01a2a718-c6bc-7c50-873d-350c995acfab",
  "name": "Jaya Sri",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T08:09:08.540Z",
  "roles": [
    {
      "id": "01a2a718-c6bc-7c50-873d-352e5036c845",
      "role": {
        "id": "01a2a718-b951-70e2-afca-b9a81fd30791",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>PATCH /api/v1/users/{id}</code></summary>

Request: `PATCH /api/v1/users/01a2a718-c6bc-7c50-873d-350c995acfab`

```json
{
  "name": "Jaya Sri K."
}
```

Response `200`:

```json
{
  "id": "01a2a718-c6bc-7c50-873d-350c995acfab",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T08:09:08.540Z",
  "roles": [
    {
      "id": "01a2a718-c6bc-7c50-873d-352e5036c845",
      "role": {
        "id": "01a2a718-b951-70e2-afca-b9a81fd30791",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>DELETE /api/v1/users/{id}/roles/{assignmentId}</code></summary>

Request: `DELETE /api/v1/users/01a2a718-c6bc-7c50-873d-350c995acfab/roles/01a2a718-c7ed-7d81-98da-5dc846cbe091`

Response `200`:

```json
{
  "id": "01a2a718-c6bc-7c50-873d-350c995acfab",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T08:09:08.540Z",
  "roles": [
    {
      "id": "01a2a718-c6bc-7c50-873d-352e5036c845",
      "role": {
        "id": "01a2a718-b951-70e2-afca-b9a81fd30791",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/deactivate</code></summary>

Request: `POST /api/v1/users/01a2a718-c7b9-79c0-a536-bda15b1ebd73/deactivate`

Response `200`:

```json
{
  "id": "01a2a718-c7b9-79c0-a536-bda15b1ebd73",
  "name": "Temp Clerk",
  "email": "temp@srividya.example",
  "status": "INACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T08:09:08.793Z",
  "roles": [
    {
      "id": "01a2a718-c7b9-79c0-a536-bdc642583160",
      "role": {
        "id": "01a2a718-b953-78e0-a906-f444dd490fae",
        "name": "DTP operator"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/activate</code></summary>

Request: `POST /api/v1/users/01a2a718-c7b9-79c0-a536-bda15b1ebd73/activate`

Response `200`:

```json
{
  "id": "01a2a718-c7b9-79c0-a536-bda15b1ebd73",
  "name": "Temp Clerk",
  "email": "temp@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-24T08:09:08.793Z",
  "roles": [
    {
      "id": "01a2a718-c7b9-79c0-a536-bdc642583160",
      "role": {
        "id": "01a2a718-b953-78e0-a906-f444dd490fae",
        "name": "DTP operator"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/reset-password</code></summary>

Request: `POST /api/v1/users/01a2a718-c7b9-79c0-a536-bda15b1ebd73/reset-password`

Response `200`:

```json
{
  "user": {
    "id": "01a2a718-c7b9-79c0-a536-bda15b1ebd73",
    "name": "Temp Clerk",
    "email": "temp@srividya.example"
  },
  "temporaryPassword": "EFyu-3xRF-Reur"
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
  "id": "01a2a718-c5fa-71c1-83b6-7fd086ce8f2d",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Hostel warden",
  "description": "Sees students and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-24T08:09:08.347Z",
  "updatedAt": "2026-12-24T08:09:08.347Z"
}
```

</details>

<details><summary><code>GET /api/v1/roles/{id}</code></summary>

Request: `GET /api/v1/roles/01a2a718-c5fa-71c1-83b6-7fd086ce8f2d`

Response `200`:

```json
{
  "id": "01a2a718-c5fa-71c1-83b6-7fd086ce8f2d",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Hostel warden",
  "description": "Sees students and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-24T08:09:08.347Z",
  "updatedAt": "2026-12-24T08:09:08.347Z",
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

Request: `PATCH /api/v1/roles/01a2a718-c5fa-71c1-83b6-7fd086ce8f2d`

```json
{
  "description": "Sees students of the hostel and marks attendance"
}
```

Response `200`:

```json
{
  "id": "01a2a718-c5fa-71c1-83b6-7fd086ce8f2d",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Hostel warden",
  "description": "Sees students of the hostel and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-24T08:09:08.347Z",
  "updatedAt": "2026-12-24T08:09:08.358Z"
}
```

</details>

<details><summary><code>POST /api/v1/roles/{id}/reset</code></summary>

Request: `POST /api/v1/roles/01a2a718-b951-70e2-afca-b9a81fd30791/reset`

Response `200`:

```json
{
  "id": "01a2a718-b951-70e2-afca-b9a81fd30791",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
  "createdAt": "2026-12-24T08:09:05.105Z",
  "updatedAt": "2026-12-24T08:09:08.365Z",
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

Request: `DELETE /api/v1/roles/01a2a718-c5fa-71c1-83b6-7fd086ce8f2d`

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
  "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
  "createdAt": "2026-12-24T08:09:05.086Z",
  "updatedAt": "2026-12-24T08:09:05.314Z",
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
  "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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
  "createdAt": "2026-12-24T08:09:05.086Z",
  "updatedAt": "2026-12-24T08:09:07.860Z"
}
```

</details>

<details><summary><code>GET /api/v1/organization/settings</code></summary>

Request: `GET /api/v1/organization/settings`

Response `200`:

```json
{
  "id": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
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

Request: `GET /api/v1/branches/01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
{
  "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "KPHB Campus",
  "code": "KPHB",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T08:09:05.225Z",
  "updatedAt": "2026-12-24T08:09:05.225Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/branches/{id}</code></summary>

Request: `PATCH /api/v1/branches/01a2a718-b9cc-7191-a2a5-6dfd94da99b6`

```json
{
  "name": "Ameerpet Campus"
}
```

Response `200`:

```json
{
  "id": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Ameerpet Campus",
  "code": "AMP",
  "status": "ACTIVE",
  "createdAt": "2026-12-24T08:09:05.229Z",
  "updatedAt": "2026-12-24T08:09:07.905Z"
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
      "id": "01a2a719-ce2d-7d43-b526-b34a65207165",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "actorType": "user",
      "actorId": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "action": "enrol",
      "entity": "student",
      "entityId": "01a2a719-cdfe-73c3-92f3-48074c6457db",
      "details": {
        "year": "2026-27",
        "rollNo": "40",
        "section": "A"
      },
      "createdAt": "2026-12-24T08:10:15.980Z"
    },
    {
      "id": "01a2a719-ce00-7e91-9e0f-8a5040ea9404",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "actorType": "user",
      "actorId": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "action": "admit",
      "entity": "student",
      "entityId": "01a2a719-cdfe-73c3-92f3-48074c6457db",
      "details": {
        "fullName": "Kiran Teja",
        "admissionNo": "SVJC/26/0009"
      },
      "createdAt": "2026-12-24T08:10:15.936Z"
    },
    {
      "id": "01a2a719-cde7-7dc1-8a93-9ef34e5cf327",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "actorType": "user",
      "actorId": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "action": "undo promotion",
      "entity": "students",
      "entityId": "01a2a719-cdc6-7753-9ce7-e190e8fb2528",
      "details": {
        "students": 2
      },
      "createdAt": "2026-12-24T08:10:15.910Z"
    }
  ],
  "total": 208,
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
  "id": "01a2a719-bc66-7d31-88dd-6f1d1cf05f2c",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Transfer certificate",
  "isRequired": true,
  "visibleInPortal": true,
  "isActive": true,
  "createdAt": "2026-12-24T08:10:11.431Z",
  "updatedAt": "2026-12-24T08:10:11.431Z"
}
```

</details>

<details><summary><code>POST /api/v1/students</code></summary>

Request: `POST /api/v1/students`

```json
{
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "admissionDate": "2026-06-10",
  "enrolment": {
    "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
    "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6"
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
  "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdAt": "2026-12-24T08:10:11.496Z",
  "updatedAt": "2026-12-24T08:10:11.496Z",
  "guardians": [
    {
      "id": "01a2a719-bcac-7461-8e1d-66e65e0a2adc",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "guardianId": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T08:10:11.498Z",
        "updatedAt": "2026-12-24T08:10:11.498Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a719-bca7-7203-b7c1-2d49da849467",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-24T08:10:11.496Z",
      "updatedAt": "2026-12-24T08:10:11.496Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a719-bca7-7203-b7c1-2d34d1e67285",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:11.496Z"
    }
  ],
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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

Request: `GET /api/v1/students?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "admissionNo": "SVJC/26/0001",
      "fullName": "Aarav Reddy",
      "surname": "Reddy",
      "gender": "MALE",
      "phone": "9000000001",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
          "name": "2026-27"
        },
        "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
        "rollNo": null,
        "status": "ACTIVE"
      }
    },
    {
      "id": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "surname": "Sharma",
      "gender": "FEMALE",
      "phone": "9000000002",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
          "name": "2026-27"
        },
        "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
        "rollNo": null,
        "status": "ACTIVE"
      }
    },
    {
      "id": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
      "admissionNo": "SVJC/26/0003",
      "fullName": "Charan Naidu",
      "surname": "Naidu",
      "gender": "MALE",
      "phone": "9000000003",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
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

Request: `GET /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576`

Response `200`:

```json
{
  "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdAt": "2026-12-24T08:10:11.496Z",
  "updatedAt": "2026-12-24T08:10:11.496Z",
  "guardians": [
    {
      "id": "01a2a719-bcac-7461-8e1d-66e65e0a2adc",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "guardianId": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T08:10:11.498Z",
        "updatedAt": "2026-12-24T08:10:11.498Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a719-bca7-7203-b7c1-2d49da849467",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-24T08:10:11.496Z",
      "updatedAt": "2026-12-24T08:10:11.496Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a719-bca7-7203-b7c1-2d34d1e67285",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:11.496Z"
    }
  ],
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

Request: `GET /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576`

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

Request: `POST /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/guardians`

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
  "id": "01a2a719-bdf4-7a01-8f4b-f6cf7199a2e3",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
  "guardianId": "01a2a719-bdf3-7280-97bc-28a67635cb1f",
  "relation": "MOTHER",
  "isPrimary": false,
  "guardian": {
    "id": "01a2a719-bdf3-7280-97bc-28a67635cb1f",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "fullName": "Padma Reddy",
    "phone": "9000000011",
    "email": null,
    "occupation": null,
    "createdAt": "2026-12-24T08:10:11.827Z",
    "updatedAt": "2026-12-24T08:10:11.827Z"
  }
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/documents</code></summary>

Request: `POST /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/documents`

Form fields (multipart):
```
{
  "documentTypeId": "01a2a719-bc66-7d31-88dd-6f1d1cf05f2c",
  "file": "<file transfer-certificate.pdf>"
}
```

Response `201`:

```json
{
  "id": "01a2a719-beb7-74c0-ad63-4733ea652465",
  "status": "UPLOADED",
  "note": null,
  "uploadedByName": "Lakshmi Prasad",
  "verifiedByName": null,
  "verifiedAt": null,
  "createdAt": "2026-12-24T08:10:12.023Z",
  "documentType": {
    "id": "01a2a719-bc66-7d31-88dd-6f1d1cf05f2c",
    "name": "Transfer certificate",
    "visibleInPortal": true
  },
  "file": {
    "id": "01a2a719-beb3-7352-8a6a-5e03e99d0b98",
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
  "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "sectionId": "01a2a718-c508-7052-b96e-a3d937e16c4a",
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
    "id": "01a2a719-be68-7ca3-80b9-78107cbb3914",
    "code": "IMP-0001"
  }
}
```

</details>

<details><summary><code>GET /api/v1/students/imports/{id}</code></summary>

Request: `GET /api/v1/students/imports/01a2a719-be68-7ca3-80b9-78107cbb3914`

Response `200`:

```json
{
  "id": "01a2a719-be68-7ca3-80b9-78107cbb3914",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "number": 1,
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "sectionId": "01a2a718-c508-7052-b96e-a3d937e16c4a",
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
  "importedBy": "01a2a718-c766-79c0-8f98-9e21d81fd9cc",
  "createdAt": "2026-12-24T08:10:11.944Z",
  "code": "IMP-0001",
  "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
  "branchName": "KPHB Campus",
  "academicYearName": "2026-27",
  "importedByName": "Naveen DTP",
  "students": [
    {
      "id": "01a2a719-be6b-71d1-84ed-433f81661c6a",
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

Request: `PATCH /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576`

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
  "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdAt": "2026-12-24T08:10:11.496Z",
  "updatedAt": "2026-12-24T08:10:11.798Z",
  "guardians": [
    {
      "id": "01a2a719-bcac-7461-8e1d-66e65e0a2adc",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "guardianId": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T08:10:11.498Z",
        "updatedAt": "2026-12-24T08:10:11.498Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a719-bca7-7203-b7c1-2d49da849467",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-24T08:10:11.496Z",
      "updatedAt": "2026-12-24T08:10:11.496Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a719-bca7-7203-b7c1-2d34d1e67285",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:11.496Z"
    }
  ],
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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

Request: `DELETE /api/v1/students/01a2a719-c063-7292-8551-864f9fcc2114`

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
    "id": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "fullName": "Srinivas Reddy",
    "phone": "9000000001",
    "email": null,
    "occupation": null,
    "createdAt": "2026-12-24T08:10:11.498Z",
    "updatedAt": "2026-12-24T08:10:11.498Z",
    "students": [
      {
        "id": "01a2a719-bcac-7461-8e1d-66e65e0a2adc",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
        "guardianId": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
        "relation": "FATHER",
        "isPrimary": true,
        "student": {
          "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
        }
      }
    ]
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}/guardians/{guardianId}</code></summary>

Request: `PATCH /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/guardians/01a2a719-bdf3-7280-97bc-28a67635cb1f`

```json
{
  "occupation": "Teacher"
}
```

Response `200`:

```json
{
  "id": "01a2a719-bdf4-7a01-8f4b-f6cf7199a2e3",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
  "guardianId": "01a2a719-bdf3-7280-97bc-28a67635cb1f",
  "relation": "MOTHER",
  "isPrimary": false,
  "guardian": {
    "id": "01a2a719-bdf3-7280-97bc-28a67635cb1f",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "fullName": "Padma Reddy",
    "phone": "9000000011",
    "email": null,
    "occupation": "Teacher",
    "createdAt": "2026-12-24T08:10:11.827Z",
    "updatedAt": "2026-12-24T08:10:11.839Z"
  }
}
```

</details>

<details><summary><code>DELETE /api/v1/students/{id}/guardians/{guardianId}</code></summary>

Request: `DELETE /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/guardians/01a2a719-bdf3-7280-97bc-28a67635cb1f`

Response `200`:

```json
{
  "removed": true
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/enrolments</code></summary>

Request: `POST /api/v1/students/01a2a719-cdfe-73c3-92f3-48074c6457db/enrolments`

```json
{
  "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
  "rollNo": "40"
}
```

Response `201`:

```json
{
  "id": "01a2a719-ce2b-72c0-8045-4b12448505fc",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "studentId": "01a2a719-cdfe-73c3-92f3-48074c6457db",
  "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
  "rollNo": "40",
  "status": "ACTIVE",
  "enrolledOn": "2026-12-24T00:00:00.000Z",
  "endedOn": null,
  "reason": null,
  "createdAt": "2026-12-24T08:10:15.979Z",
  "updatedAt": "2026-12-24T08:10:15.979Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}/enrolments/{enrolmentId}</code></summary>

Request: `PATCH /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/enrolments/01a2a719-bca7-7203-b7c1-2d49da849467`

```json
{
  "rollNo": "101"
}
```

Response `200`:

```json
{
  "id": "01a2a719-bca7-7203-b7c1-2d49da849467",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
  "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
  "rollNo": "101",
  "status": "ACTIVE",
  "enrolledOn": "2026-06-10T00:00:00.000Z",
  "endedOn": null,
  "reason": "Admission",
  "createdAt": "2026-12-24T08:10:11.496Z",
  "updatedAt": "2026-12-24T08:10:11.861Z"
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/change-section</code></summary>

Request: `POST /api/v1/students/01a2a719-bd08-7ae2-a1db-d432ad867dd0/change-section`

```json
{
  "classId": "01a2a718-c508-7052-b96e-a3d937e16c4a",
  "effectiveOn": "2026-07-01",
  "reason": "Medium change",
  "rollNo": "30"
}
```

Response `200`:

```json
{
  "id": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdAt": "2026-12-24T08:10:11.592Z",
  "updatedAt": "2026-12-24T08:10:11.592Z",
  "guardians": [
    {
      "id": "01a2a719-bd0c-7cd1-9b58-3326468c96da",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
      "guardianId": "01a2a719-bd0a-7ea0-a412-8a9ad76fe02f",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a719-bd0a-7ea0-a412-8a9ad76fe02f",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "fullName": "Venkat Naidu",
        "phone": "9000000003",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T08:10:11.594Z",
        "updatedAt": "2026-12-24T08:10:11.594Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a719-bfe3-7a20-8fc8-e0af1cc86baf",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "classId": "01a2a718-c508-7052-b96e-a3d937e16c4a",
      "rollNo": "30",
      "status": "ACTIVE",
      "enrolledOn": "2026-07-01T00:00:00.000Z",
      "endedOn": null,
      "reason": "Medium change",
      "createdAt": "2026-12-24T08:10:12.323Z",
      "updatedAt": "2026-12-24T08:10:12.323Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    },
    {
      "id": "01a2a719-bd08-7ae2-a1db-d45a580065f3",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "rollNo": null,
      "status": "MOVED",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-06-30T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-24T08:10:11.592Z",
      "updatedAt": "2026-12-24T08:10:12.322Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a719-bd08-7ae2-a1db-d44cbe9f8862",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:11.592Z"
    }
  ],
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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

Request: `POST /api/v1/students/01a2a719-bd39-77f2-9b58-18f5790c1981/change-branch`

```json
{
  "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
  "classId": "01a2a718-c524-7821-9bfa-9fcbedbc1500",
  "effectiveOn": "2026-07-01",
  "reason": "Family moved to Ameerpet"
}
```

Response `200`:

```json
{
  "id": "01a2a719-bd39-77f2-9b58-18f5790c1981",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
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
  "createdAt": "2026-12-24T08:10:11.641Z",
  "updatedAt": "2026-12-24T08:10:12.360Z",
  "guardians": [
    {
      "id": "01a2a719-bd3d-7581-bae7-c881f39fe2c2",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd39-77f2-9b58-18f5790c1981",
      "guardianId": "01a2a719-bd3b-7743-9fd5-599d3de2bdba",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a719-bd3b-7743-9fd5-599d3de2bdba",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "fullName": "Mohan Rao",
        "phone": "9000000004",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T08:10:11.643Z",
        "updatedAt": "2026-12-24T08:10:11.643Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a719-c007-7000-b24d-6c03ab3b50bd",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd39-77f2-9b58-18f5790c1981",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
      "classId": "01a2a718-c524-7821-9bfa-9fcbedbc1500",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-07-01T00:00:00.000Z",
      "endedOn": null,
      "reason": "Family moved to Ameerpet",
      "createdAt": "2026-12-24T08:10:12.359Z",
      "updatedAt": "2026-12-24T08:10:12.359Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
        "name": "Ameerpet Campus"
      },
      "section": "Junior (1st Year) › BiPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c492-7a73-9f1c-b75534753304",
          "name": "BiPC",
          "level": 2
        },
        {
          "id": "01a2a718-c494-7db3-90f5-87da06e9f778",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    },
    {
      "id": "01a2a719-bd39-77f2-9b58-19102e41c4e1",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd39-77f2-9b58-18f5790c1981",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "classId": "01a2a718-c508-7052-b96e-a3d937e16c4a",
      "rollNo": null,
      "status": "MOVED",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-06-30T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-24T08:10:11.641Z",
      "updatedAt": "2026-12-24T08:10:12.358Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a718-c48e-70c3-b03e-980c2212fb90",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a719-bd39-77f2-9b58-19023fed24a8",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd39-77f2-9b58-18f5790c1981",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:11.641Z"
    }
  ],
  "branch": {
    "id": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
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

Request: `GET /api/v1/students/imports?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a719-be68-7ca3-80b9-78107cbb3914",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "number": 1,
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "sectionId": "01a2a718-c508-7052-b96e-a3d937e16c4a",
      "fileName": "section-b.csv",
      "totalRows": 2,
      "importedCount": 1,
      "excludedCount": 1,
      "importedBy": "01a2a718-c766-79c0-8f98-9e21d81fd9cc",
      "createdAt": "2026-12-24T08:10:11.944Z",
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
    "id": "01a2a719-bc6d-7cb2-aa40-23daf41c3f70",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Passport photo",
    "isRequired": true,
    "visibleInPortal": false,
    "isActive": true,
    "createdAt": "2026-12-24T08:10:11.437Z",
    "updatedAt": "2026-12-24T08:10:11.450Z",
    "_count": {
      "documents": 0
    }
  },
  {
    "id": "01a2a719-bc66-7d31-88dd-6f1d1cf05f2c",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Transfer certificate",
    "isRequired": true,
    "visibleInPortal": true,
    "isActive": true,
    "createdAt": "2026-12-24T08:10:11.431Z",
    "updatedAt": "2026-12-24T08:10:11.431Z",
    "_count": {
      "documents": 0
    }
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/document-types/{id}</code></summary>

Request: `PATCH /api/v1/document-types/01a2a719-bc6d-7cb2-aa40-23daf41c3f70`

```json
{
  "isRequired": true
}
```

Response `200`:

```json
{
  "id": "01a2a719-bc6d-7cb2-aa40-23daf41c3f70",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Passport photo",
  "isRequired": true,
  "visibleInPortal": false,
  "isActive": true,
  "createdAt": "2026-12-24T08:10:11.437Z",
  "updatedAt": "2026-12-24T08:10:11.450Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/document-types/{id}</code></summary>

Request: `DELETE /api/v1/document-types/01a2a719-bc73-7cd2-94f1-dce8096caeba`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}/documents</code></summary>

Request: `GET /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/documents`

Response `200`:

```json
{
  "documents": [
    {
      "id": "01a2a719-bec9-7c81-bfe9-5a2d73aa6204",
      "status": "UPLOADED",
      "note": null,
      "uploadedByName": "Lakshmi Prasad",
      "verifiedByName": null,
      "verifiedAt": null,
      "createdAt": "2026-12-24T08:10:12.041Z",
      "documentType": {
        "id": "01a2a719-bc6d-7cb2-aa40-23daf41c3f70",
        "name": "Passport photo",
        "visibleInPortal": false
      },
      "file": {
        "id": "01a2a719-bec7-7853-ab05-19fbd96dcf2c",
        "originalName": "photo.png",
        "mimeType": "image/png",
        "sizeBytes": 70
      }
    },
    {
      "id": "01a2a719-beb7-74c0-ad63-4733ea652465",
      "status": "UPLOADED",
      "note": null,
      "uploadedByName": "Lakshmi Prasad",
      "verifiedByName": null,
      "verifiedAt": null,
      "createdAt": "2026-12-24T08:10:12.023Z",
      "documentType": {
        "id": "01a2a719-bc66-7d31-88dd-6f1d1cf05f2c",
        "name": "Transfer certificate",
        "visibleInPortal": true
      },
      "file": {
        "id": "01a2a719-beb3-7352-8a6a-5e03e99d0b98",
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

Request: `PATCH /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/documents/01a2a719-beb7-74c0-ad63-4733ea652465`

```json
{
  "status": "VERIFIED",
  "note": "Original seen"
}
```

Response `200`:

```json
{
  "id": "01a2a719-beb7-74c0-ad63-4733ea652465",
  "status": "VERIFIED",
  "note": "Original seen",
  "uploadedByName": "Lakshmi Prasad",
  "verifiedByName": "Lakshmi Prasad",
  "verifiedAt": "2026-12-24T08:10:12.059Z",
  "createdAt": "2026-12-24T08:10:12.023Z",
  "documentType": {
    "id": "01a2a719-bc66-7d31-88dd-6f1d1cf05f2c",
    "name": "Transfer certificate",
    "visibleInPortal": true
  },
  "file": {
    "id": "01a2a719-beb3-7352-8a6a-5e03e99d0b98",
    "originalName": "transfer-certificate.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 125
  }
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}/documents/{docId}/file</code></summary>

Request: `GET /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/documents/01a2a719-beb7-74c0-ad63-4733ea652465/file`

Response `200`:

A file: `application/pdf`, 125 bytes, `attachment; filename*=UTF-8''transfer-certificate.pdf`.

</details>

<details><summary><code>DELETE /api/v1/students/{id}/documents/{docId}</code></summary>

Request: `DELETE /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/documents/01a2a719-bec9-7c81-bfe9-5a2d73aa6204`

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
| `POST` | `/api/v1/attendance/bandh` | Mark a bandh: students without a mark that day become HOLIDAY | Permission `attendance.calendar.update` |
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
  "timeZone": "Asia/Kolkata",
  "duplicateWindowMinutes": 5,
  "allowBiometricOnHoliday": false
}
```

</details>

<details><summary><code>GET /api/v1/attendance/roster</code></summary>

Request: `GET /api/v1/attendance/roster?classId=01a2a718-c4fb-77a2-8c07-470694df6fb6&date=2026-12-23`

Response `200`:

```json
{
  "date": "2026-12-23",
  "today": "2026-12-24",
  "period": 0,
  "markingMode": "DAILY",
  "periods": [
    {
      "id": "01a2a719-c10a-7390-9e1a-7390403b4035",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "number": 1,
      "name": "Period 1 (Assembly)",
      "startsAt": "09:00",
      "endsAt": "09:55",
      "slotType": "CLASS",
      "trackBiometric": true,
      "graceMinutes": 10,
      "createdAt": "2026-12-24T08:10:12.619Z",
      "updatedAt": "2026-12-24T08:10:12.654Z"
    },
    {
      "id": "01a2a719-c118-73a3-8d96-d8b12ffe77a0",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "number": 2,
      "name": "Period 2",
      "startsAt": "09:50",
      "endsAt": "10:40",
      "slotType": "CLASS",
      "trackBiometric": true,
      "graceMinutes": 10,
      "createdAt": "2026-12-24T08:10:12.632Z",
      "updatedAt": "2026-12-24T08:10:12.632Z"
    }
  ],
  "lockDays": 3,
  "locked": false,
  "section": {
    "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
    "name": "A",
    "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
  },
  "academicYear": {
    "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
    "name": "2026-27"
  },
  "workingDay": true,
  "reason": null,
  "marked": false,
  "lastMarkedBy": null,
  "blocked": null,
  "students": [
    {
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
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
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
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
  "classId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
  "date": "2026-12-23",
  "entries": [
    {
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "status": "PRESENT"
    },
    {
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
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
    "01a2a718-c508-7052-b96e-a3d937e16c4a",
    "01a2a718-c516-79f0-9f78-ef686b13ba21"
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
      "classId": "01a2a718-c508-7052-b96e-a3d937e16c4a",
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "marked": 2
    },
    {
      "classId": "01a2a718-c516-79f0-9f78-ef686b13ba21",
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "marked": 0
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/daily-summary</code></summary>

Request: `GET /api/v1/attendance/daily-summary?branchId=01a2a718-b9c8-7f83-85d1-883036837c78&date=2026-12-23`

Response `200`:

```json
{
  "date": "2026-12-23",
  "today": "2026-12-24",
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "name": "KPHB Campus"
  },
  "markingMode": "DAILY",
  "periods": 2,
  "academicYear": {
    "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
    "name": "2026-27"
  },
  "workingDay": true,
  "reason": null,
  "sections": [
    {
      "section": {
        "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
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
        "ON_LEAVE": 0,
        "HOLIDAY": 0
      }
    },
    {
      "section": {
        "id": "01a2a718-c508-7052-b96e-a3d937e16c4a",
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
        "ON_LEAVE": 0,
        "HOLIDAY": 0
      }
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/reports/{kind}</code></summary>

Request: `GET /api/v1/attendance/reports/daily?branchId=01a2a718-b9c8-7f83-85d1-883036837c78&date=2026-12-23`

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

<details><summary><code>POST /api/v1/attendance/bandh</code></summary>

Request: `POST /api/v1/attendance/bandh`

```json
{
  "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
  "date": "2026-12-23",
  "reason": "Statewide bandh"
}
```

Response `200`:

```json
{
  "markedHoliday": 2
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
        "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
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
          "ON_LEAVE": 0,
          "HOLIDAY": 0
        },
        "percentage": null
      },
      {
        "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
          "ON_LEAVE": 0,
          "HOLIDAY": 0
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
        "ON_LEAVE": 0,
        "HOLIDAY": 0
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
      "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
      "name": "Ameerpet Campus",
      "staff": 1,
      "counts": {
        "PRESENT": 0,
        "ABSENT": 0,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0,
        "HOLIDAY": 0
      },
      "notMarked": 1
    },
    {
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "name": "KPHB Campus",
      "staff": 4,
      "counts": {
        "PRESENT": 0,
        "ABSENT": 0,
        "LATE": 0,
        "HALF_DAY": 1,
        "ON_LEAVE": 0,
        "HOLIDAY": 0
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

Request: `GET /api/v1/attendance/history?studentId=01a2a719-bcd8-70f2-bcb9-959e72a06727&date=2026-12-23`

Response `200`:

```json
{
  "student": {
    "id": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
    "fullName": "Bhavya Sharma",
    "admissionNo": "SVJC/26/0002"
  },
  "date": "2026-12-23",
  "period": 0,
  "versions": [
    {
      "id": "01a2a719-c223-76c1-bd6e-02311ce074cb",
      "status": "PRESENT",
      "remark": null,
      "source": "MANUAL",
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "current": true,
      "reason": null,
      "inTime": null,
      "outTime": null,
      "by": "Jaya Sri K.",
      "at": "2026-12-24T08:10:12.900Z"
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/section-report</code></summary>

Request: `GET /api/v1/attendance/section-report?classId=01a2a718-c4fb-77a2-8c07-470694df6fb6&from=2026-12-01&to=2026-12-24`

Response `200`:

```json
{
  "section": {
    "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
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
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "fullName": "Bhavya Sharma",
      "admissionNo": "SVJC/26/0002",
      "rollNo": null,
      "counts": {
        "PRESENT": 2,
        "ABSENT": 0,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0,
        "HOLIDAY": 0
      },
      "percentage": 100
    },
    {
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "fullName": "Aarav Reddy",
      "admissionNo": "SVJC/26/0001",
      "rollNo": "101",
      "counts": {
        "PRESENT": 1,
        "ABSENT": 1,
        "LATE": 0,
        "HALF_DAY": 0,
        "ON_LEAVE": 0,
        "HOLIDAY": 0
      },
      "percentage": 50
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}/attendance</code></summary>

Request: `GET /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/attendance?from=2026-12-01&to=2026-12-24`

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
    "ON_LEAVE": 0,
    "HOLIDAY": 0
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
    "mergeRule": null,
    "duplicateWindowMinutes": null,
    "allowBiometricOnHoliday": null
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
    "timeZone": "Asia/Kolkata",
    "duplicateWindowMinutes": 5,
    "allowBiometricOnHoliday": false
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
  "timeZone": "Asia/Kolkata",
  "duplicateWindowMinutes": 5,
  "allowBiometricOnHoliday": false
}
```

</details>

<details><summary><code>GET /api/v1/attendance/periods</code></summary>

Request: `GET /api/v1/attendance/periods?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
[
  {
    "id": "01a2a719-c10a-7390-9e1a-7390403b4035",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "number": 1,
    "name": "Period 1 (Assembly)",
    "startsAt": "09:00",
    "endsAt": "09:55",
    "slotType": "CLASS",
    "trackBiometric": true,
    "graceMinutes": 10,
    "createdAt": "2026-12-24T08:10:12.619Z",
    "updatedAt": "2026-12-24T08:10:12.654Z"
  },
  {
    "id": "01a2a719-c118-73a3-8d96-d8b12ffe77a0",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "number": 2,
    "name": "Period 2",
    "startsAt": "09:50",
    "endsAt": "10:40",
    "slotType": "CLASS",
    "trackBiometric": true,
    "graceMinutes": 10,
    "createdAt": "2026-12-24T08:10:12.632Z",
    "updatedAt": "2026-12-24T08:10:12.632Z"
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/periods</code></summary>

Request: `POST /api/v1/attendance/periods`

```json
{
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "number": 1,
  "name": "Period 1",
  "startsAt": "09:00",
  "endsAt": "09:50"
}
```

Response `201`:

```json
{
  "id": "01a2a719-c10a-7390-9e1a-7390403b4035",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "number": 1,
  "name": "Period 1",
  "startsAt": "09:00",
  "endsAt": "09:50",
  "slotType": "CLASS",
  "trackBiometric": true,
  "graceMinutes": 10,
  "createdAt": "2026-12-24T08:10:12.619Z",
  "updatedAt": "2026-12-24T08:10:12.619Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/attendance/periods/{id}</code></summary>

Request: `PATCH /api/v1/attendance/periods/01a2a719-c10a-7390-9e1a-7390403b4035`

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
  "id": "01a2a719-c10a-7390-9e1a-7390403b4035",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "number": 1,
  "name": "Period 1 (Assembly)",
  "startsAt": "09:00",
  "endsAt": "09:55",
  "slotType": "CLASS",
  "trackBiometric": true,
  "graceMinutes": 10,
  "createdAt": "2026-12-24T08:10:12.619Z",
  "updatedAt": "2026-12-24T08:10:12.654Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/periods/{id}</code></summary>

Request: `DELETE /api/v1/attendance/periods/01a2a719-c125-7942-befd-8acfcb6196bb`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/attendance/calendar</code></summary>

Request: `GET /api/v1/attendance/calendar?branchId=01a2a718-b9c8-7f83-85d1-883036837c78&from=2026-12-01&to=2026-12-31`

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
      "id": "01a2a719-c14a-7c91-9162-034ef4bc0b69",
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
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "date": "2026-12-27",
  "working": true,
  "note": "Make-up day for the rain"
}
```

Response `200`:

```json
{
  "id": "01a2a719-c14a-7c91-9162-034ef4bc0b69",
  "date": "2026-12-27",
  "working": true,
  "note": "Make-up day for the rain"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/working-days/{id}</code></summary>

Request: `DELETE /api/v1/attendance/working-days/01a2a719-c155-7553-93f4-11253b70a7b7`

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
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "id": "01a2a719-c558-7ec3-8517-1c8c618336d1",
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

Request: `GET /api/v1/attendance/imports?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
[
  {
    "id": "01a2a719-c558-7ec3-8517-1c8c618336d1",
    "code": "ATT-0001",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "fileName": "register.csv",
    "rowsTotal": 3,
    "rowsSaved": 2,
    "excludedCount": 1,
    "createdByName": "Lakshmi Prasad",
    "createdAt": "2026-12-24T08:10:13.721Z"
  }
]
```

</details>

<details><summary><code>GET /api/v1/attendance/imports/{id}</code></summary>

Request: `GET /api/v1/attendance/imports/01a2a719-c558-7ec3-8517-1c8c618336d1`

Response `200`:

```json
{
  "id": "01a2a719-c558-7ec3-8517-1c8c618336d1",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
  "createdByName": "Lakshmi Prasad",
  "createdAt": "2026-12-24T08:10:13.721Z",
  "code": "ATT-0001"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/alerts/run</code></summary>

Request: `POST /api/v1/attendance/alerts/run?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
{
  "alerts": 0
}
```

</details>

<details><summary><code>GET /api/v1/attendance/alerts</code></summary>

Request: `GET /api/v1/attendance/alerts?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
[]
```

</details>

## 7. Staff check-in and leave

**Staff, branch admin.** A staff member of a branch logs in (the live server mode uses Ravi Kumar from flow 4), checks in and out and asks for leave; an admin sees the day’s staff register and approves or rejects the requests.

| Step | Method | Path | What it does | Who may call |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/auth/login` | Log in (staff, parents, students) | Anyone (no login) |
| 2 | `POST` | `/api/v1/auth/change-password` | Change your password | Any logged-in user |
| 3 | `POST` | `/api/v1/attendance/staff/check-in` | Check in (staff) | Permission `attendance.staff.self` |
| 4 | `POST` | `/api/v1/attendance/staff/check-out` | Check out (staff) | Permission `attendance.staff.self` |
| 5 | `GET` | `/api/v1/attendance/staff/me` | My own attendance (staff) | Permission `attendance.staff.self` |
| 6 | `GET` | `/api/v1/attendance/staff` | Staff register of a branch for a day | Permission `attendance.staff.view` |
| 7 | `POST` | `/api/v1/attendance/leave-requests` | Request leave (staff, or for a student) | Permission `attendance.leave.request` |
| 8 | `GET` | `/api/v1/attendance/leave-requests` | List leave requests | Any staff user of the organization |
| 9 | `POST` | `/api/v1/attendance/leave-requests/{id}/approve` | Approve a leave request | Permission `attendance.leave.approve` |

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
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
}
```

Response `200`:

```json
{
  "status": "HALF_DAY",
  "checkIn": "2026-12-24T08:10:13.127Z",
  "note": "Arrived 295 min late"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/staff/check-out</code></summary>

Request: `POST /api/v1/attendance/staff/check-out`

Response `200`:

```json
{
  "status": "HALF_DAY",
  "checkIn": "2026-12-24T08:10:13.127Z",
  "checkOut": "2026-12-24T08:10:13.142Z",
  "note": "Arrived 295 min late; Left 200 min early; Worked 0 min"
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
      "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "name": "KPHB Campus"
    }
  ],
  "record": {
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "status": "HALF_DAY",
    "checkIn": "2026-12-24T08:10:13.127Z",
    "checkOut": "2026-12-24T08:10:13.142Z",
    "remark": "Arrived 295 min late; Left 200 min early; Worked 0 min",
    "source": "MANUAL"
  }
}
```

</details>

<details><summary><code>GET /api/v1/attendance/staff</code></summary>

Request: `GET /api/v1/attendance/staff?branchId=01a2a718-b9c8-7f83-85d1-883036837c78&date=2026-12-23`

Response `200`:

```json
{
  "date": "2026-12-23",
  "today": "2026-12-24",
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "name": "KPHB Campus"
  },
  "workingDay": true,
  "reason": null,
  "locked": false,
  "staff": [
    {
      "userId": "01a2a718-c6bc-7c50-873d-350c995acfab",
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
      "userId": "01a2a718-c766-79c0-8f98-9e21d81fd9cc",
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
      "userId": "01a2a718-c664-79c1-8505-d2952b40cd26",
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
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "fromDate": "2027-01-07",
  "toDate": "2027-01-08",
  "reason": "Sister’s wedding"
}
```

Response `201`:

```json
{
  "id": "01a2a719-c367-75c1-8393-4658144987b1",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a2a718-c6bc-7c50-873d-350c995acfab",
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
  "createdAt": "2026-12-24T08:10:13.224Z"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/leave-requests</code></summary>

Request: `GET /api/v1/attendance/leave-requests?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
[
  {
    "id": "01a2a719-c367-75c1-8393-4658144987b1",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a2a718-c6bc-7c50-873d-350c995acfab",
    "personName": "Jaya Sri K.",
    "fromDate": "2027-01-07",
    "toDate": "2027-01-08",
    "halfDay": false,
    "reason": "Sister’s wedding",
    "status": "APPROVED",
    "requestedByName": "Jaya Sri K.",
    "decidedByName": "Lakshmi Prasad",
    "decidedAt": "2026-12-24T08:10:13.276Z",
    "decisionNote": "Approved. Arrange a substitute.",
    "createdAt": "2026-12-24T08:10:13.224Z",
    "canDecide": false,
    "canCancel": false
  },
  {
    "id": "01a2a719-c37d-72e3-9cc5-10f85b257807",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "person": "STUDENT",
    "studentId": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
    "userId": null,
    "personName": "Charan Naidu",
    "fromDate": "2026-12-31",
    "toDate": "2026-12-31",
    "halfDay": true,
    "reason": "Doctor’s appointment",
    "status": "REJECTED",
    "requestedByName": "Lakshmi Prasad",
    "decidedByName": "Ravi Kumar",
    "decidedAt": "2026-12-24T08:10:13.283Z",
    "decisionNote": "Exam that day",
    "createdAt": "2026-12-24T08:10:13.245Z",
    "canDecide": false,
    "canCancel": false
  },
  {
    "id": "01a2a719-c391-7da2-bdb6-9b96b81903b5",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a2a718-c6bc-7c50-873d-350c995acfab",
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
    "createdAt": "2026-12-24T08:10:13.266Z",
    "canDecide": false,
    "canCancel": false
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/approve</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a2a719-c367-75c1-8393-4658144987b1/approve`

```json
{
  "note": "Approved. Arrange a substitute."
}
```

Response `200`:

```json
{
  "id": "01a2a719-c367-75c1-8393-4658144987b1",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a2a718-c6bc-7c50-873d-350c995acfab",
  "personName": "Jaya Sri K.",
  "fromDate": "2027-01-07",
  "toDate": "2027-01-08",
  "halfDay": false,
  "reason": "Sister’s wedding",
  "status": "APPROVED",
  "requestedByName": "Jaya Sri K.",
  "decidedByName": "Lakshmi Prasad",
  "decidedAt": "2026-12-24T08:10:13.276Z",
  "decisionNote": "Approved. Arrange a substitute.",
  "createdAt": "2026-12-24T08:10:13.224Z",
  "daysMarked": 0
}
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/reject</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a2a719-c37d-72e3-9cc5-10f85b257807/reject`

```json
{
  "note": "Exam that day"
}
```

Response `200`:

```json
{
  "id": "01a2a719-c37d-72e3-9cc5-10f85b257807",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "person": "STUDENT",
  "studentId": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
  "userId": null,
  "personName": "Charan Naidu",
  "fromDate": "2026-12-31",
  "toDate": "2026-12-31",
  "halfDay": true,
  "reason": "Doctor’s appointment",
  "status": "REJECTED",
  "requestedByName": "Lakshmi Prasad",
  "decidedByName": "Ravi Kumar",
  "decidedAt": "2026-12-24T08:10:13.283Z",
  "decisionNote": "Exam that day",
  "createdAt": "2026-12-24T08:10:13.245Z"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/cancel</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a2a719-c391-7da2-bdb6-9b96b81903b5/cancel`

Response `200`:

```json
{
  "id": "01a2a719-c391-7da2-bdb6-9b96b81903b5",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a2a718-c6bc-7c50-873d-350c995acfab",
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
  "createdAt": "2026-12-24T08:10:13.266Z"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/staff/markings</code></summary>

Request: `POST /api/v1/attendance/staff/markings`

```json
{
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "date": "2026-12-23",
  "entries": [
    {
      "userId": "01a2a718-c6bc-7c50-873d-350c995acfab",
      "status": "PRESENT",
      "checkIn": "08:50",
      "checkOut": "17:05"
    },
    {
      "userId": "01a2a718-c766-79c0-8f98-9e21d81fd9cc",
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

Request: `GET /api/v1/attendance/shifts?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
[
  {
    "id": "01a2a719-c17f-7e50-aa9b-fd4a97f84ec3",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
    "createdAt": "2026-12-24T08:10:12.736Z",
    "updatedAt": "2026-12-24T08:10:12.770Z"
  },
  {
    "id": "01a2a719-c193-7573-8074-f2296d93dc31",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
    "createdAt": "2026-12-24T08:10:12.755Z",
    "updatedAt": "2026-12-24T08:10:12.755Z"
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/shifts</code></summary>

Request: `POST /api/v1/attendance/shifts`

```json
{
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "id": "01a2a719-c17f-7e50-aa9b-fd4a97f84ec3",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdAt": "2026-12-24T08:10:12.736Z",
  "updatedAt": "2026-12-24T08:10:12.736Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/attendance/shifts/{id}</code></summary>

Request: `PATCH /api/v1/attendance/shifts/01a2a719-c17f-7e50-aa9b-fd4a97f84ec3`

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
  "id": "01a2a719-c17f-7e50-aa9b-fd4a97f84ec3",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdAt": "2026-12-24T08:10:12.736Z",
  "updatedAt": "2026-12-24T08:10:12.770Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/shifts/{id}</code></summary>

Request: `DELETE /api/v1/attendance/shifts/01a2a719-c1b6-75a0-a0dd-f1a259bbc663`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

## 8. Connect a biometric device

**Branch admin, the device.** Register the device at a branch, map each device user to a student or staff member, then punches arrive by themselves and become attendance. A device can also be read by the server (syncMode PULL with its address): every 5 minutes, SOAP/XML or JSON.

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
| `GET` | `/api/v1/attendance/devices/{id}/polls` | Last times the server read a PULL device | Permission `attendance.device.view` |
| `GET` | `/api/v1/attendance/devices/logs-status` | Has anything new arrived from a branch's devices? | Permission `attendance.device.view` |
| `GET` | `/api/v1/attendance/punches/archive-days` | Past days whose punches are archived, and the last working day | Permission `attendance.device.view` |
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
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "name": "Main gate",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT"
}
```

Response `201`:

```json
{
  "id": "01a2a719-c3bb-7161-9e5f-6a1f094341bf",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "name": "Main gate",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT",
  "syncMode": "PUSH",
  "protocol": "JSON",
  "pullUrl": null,
  "apiUsername": null,
  "adapterConfig": null,
  "autoMapByAdmissionNo": false,
  "isActive": true,
  "lastSeenAt": null,
  "createdAt": "2026-12-24T08:10:13.308Z",
  "updatedAt": "2026-12-24T08:10:13.308Z",
  "hasApiPassword": false,
  "deviceKey": "01a2a719-c3bb-7161-9e5f-6a1f094341bf.RZFX8sFohCDgAJjcPCF51VHCbdpLPWTw"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/device-users</code></summary>

Request: `POST /api/v1/attendance/device-users`

```json
{
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "deviceUserId": "1001",
  "person": "STUDENT",
  "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576"
}
```

Response `201`:

```json
{
  "id": "01a2a719-c405-7502-b9d2-d5727f3fbfca",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "deviceUserId": "1001",
  "person": "STUDENT",
  "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
  "userId": null,
  "personName": "Aarav Reddy",
  "createdAt": "2026-12-24T08:10:13.382Z",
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

Request: `GET /api/v1/attendance/punches?branchId=01a2a718-b9c8-7f83-85d1-883036837c78&state=UNMAPPED`

Response `200`:

```json
[
  {
    "id": "01a2a719-c3df-75d3-888a-6479209e9992",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "deviceId": "01a2a719-c3bb-7161-9e5f-6a1f094341bf",
    "deviceUserId": "1002",
    "punchedAt": "2026-12-24T03:52:00.000Z",
    "receivedAt": "2026-12-24T08:10:13.343Z",
    "state": "UNMAPPED",
    "note": null,
    "deviceName": "Main gate (left)"
  },
  {
    "id": "01a2a719-c3df-75d3-888a-646185b17da1",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "deviceId": "01a2a719-c3bb-7161-9e5f-6a1f094341bf",
    "deviceUserId": "1001",
    "punchedAt": "2026-12-24T03:34:00.000Z",
    "receivedAt": "2026-12-24T08:10:13.343Z",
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
    "id": "01a2a719-c3bb-7161-9e5f-6a1f094341bf",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "name": "Main gate (left)",
    "serialNo": "ZK-KPHB-001",
    "kind": "FINGERPRINT",
    "syncMode": "PUSH",
    "protocol": "JSON",
    "pullUrl": null,
    "apiUsername": null,
    "adapterConfig": null,
    "autoMapByAdmissionNo": false,
    "isActive": true,
    "lastSeenAt": null,
    "createdAt": "2026-12-24T08:10:13.308Z",
    "updatedAt": "2026-12-24T08:10:13.326Z",
    "hasApiPassword": false,
    "online": false,
    "lastPoll": null
  },
  {
    "id": "01a2a719-c3c7-74f3-91bb-f985eb568e19",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
    "name": "Staff room",
    "serialNo": "ESSL-AMP-1",
    "kind": "FACE",
    "syncMode": "PUSH",
    "protocol": "ICLOCK",
    "pullUrl": null,
    "apiUsername": null,
    "adapterConfig": null,
    "autoMapByAdmissionNo": false,
    "isActive": true,
    "lastSeenAt": null,
    "createdAt": "2026-12-24T08:10:13.319Z",
    "updatedAt": "2026-12-24T08:10:13.319Z",
    "hasApiPassword": false,
    "online": false,
    "lastPoll": null
  }
]
```

</details>

<details><summary><code>PATCH /api/v1/attendance/devices/{id}</code></summary>

Request: `PATCH /api/v1/attendance/devices/01a2a719-c3bb-7161-9e5f-6a1f094341bf`

```json
{
  "name": "Main gate (left)"
}
```

Response `200`:

```json
{
  "id": "01a2a719-c3bb-7161-9e5f-6a1f094341bf",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "name": "Main gate (left)",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT",
  "syncMode": "PUSH",
  "protocol": "JSON",
  "pullUrl": null,
  "apiUsername": null,
  "adapterConfig": null,
  "autoMapByAdmissionNo": false,
  "isActive": true,
  "lastSeenAt": null,
  "createdAt": "2026-12-24T08:10:13.308Z",
  "updatedAt": "2026-12-24T08:10:13.326Z",
  "hasApiPassword": false
}
```

</details>

<details><summary><code>POST /api/v1/attendance/devices/{id}/new-key</code></summary>

Request: `POST /api/v1/attendance/devices/01a2a719-c3bb-7161-9e5f-6a1f094341bf/new-key`

Response `200`:

```json
{
  "id": "01a2a719-c3bb-7161-9e5f-6a1f094341bf",
  "deviceKey": "01a2a719-c3bb-7161-9e5f-6a1f094341bf.tZrpni2Ak0YVc8I2slbCDHQKF7_h5uWZ"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/devices/{id}/polls</code></summary>

Request: `GET /api/v1/attendance/devices/01a2a719-c3c7-74f3-91bb-f985eb568e19/polls`

Response `200`:

```json
[]
```

</details>

<details><summary><code>GET /api/v1/attendance/devices/logs-status</code></summary>

Request: `GET /api/v1/attendance/devices/logs-status?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
{
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "version": 2,
  "lastUpdatedAt": "2026-12-24T08:10:13.406Z"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/punches/archive-days</code></summary>

Request: `GET /api/v1/attendance/punches/archive-days?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
{
  "days": [],
  "minDate": "2026-12-23",
  "lastWorkingDay": "2026-12-23",
  "today": "2026-12-24"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/devices/{id}</code></summary>

Request: `DELETE /api/v1/attendance/devices/01a2a719-c4b1-7502-8db0-af25b5714220`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/attendance/device-users</code></summary>

Request: `GET /api/v1/attendance/device-users?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
[
  {
    "id": "01a2a719-c405-7502-b9d2-d5727f3fbfca",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "deviceUserId": "1001",
    "person": "STUDENT",
    "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
    "userId": null,
    "personName": "Aarav Reddy",
    "createdAt": "2026-12-24T08:10:13.382Z"
  },
  {
    "id": "01a2a719-c42e-7a40-9b42-f37dde1d29d0",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "deviceUserId": "9001",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a2a718-c6bc-7c50-873d-350c995acfab",
    "personName": "Jaya Sri K.",
    "createdAt": "2026-12-24T08:10:13.422Z"
  }
]
```

</details>

<details><summary><code>DELETE /api/v1/attendance/device-users/{id}</code></summary>

Request: `DELETE /api/v1/attendance/device-users/01a2a719-c42e-7a40-9b42-f37dde1d29d0`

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
  "id": "01a2a719-c69a-7e11-8785-430da4ede01b",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Unit test",
  "code": "UT",
  "description": "Monthly unit test",
  "isActive": true,
  "sortOrder": 1,
  "negativeMarks": false,
  "createdAt": "2026-12-24T08:10:14.043Z",
  "updatedAt": "2026-12-24T08:10:14.043Z"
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
  "id": "01a2a719-c6d4-7cc0-a474-5727ba71983a",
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

Request: `GET /api/v1/exams/subject-options?classId=01a2a718-c48e-70c3-b03e-980c2212fb90&branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
{
  "appliesTo": {
    "classId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
    "label": "Junior (1st Year) › MPC › Regular (IPE)"
  },
  "sections": 2,
  "sectionsWithoutSubjects": 0,
  "subjects": [
    {
      "id": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
      "code": "CHE",
      "name": "Chemistry",
      "chapters": [],
      "sections": 2,
      "attachedTo": [
        "Junior (1st Year) › MPC › Regular (IPE)"
      ]
    },
    {
      "id": "01a2a718-c573-7ca3-a120-5cbe2705e60f",
      "code": "ENG",
      "name": "English (Paper I)",
      "chapters": [],
      "sections": 2,
      "attachedTo": [
        "Junior (1st Year) › MPC › Regular (IPE)"
      ]
    },
    {
      "id": "01a2a718-c566-7d40-adcf-b65cd871d382",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "chapters": [
        {
          "id": "01a2a718-c591-7ff2-8eac-b90c0cb8e0b2",
          "name": "Matrices"
        },
        {
          "id": "01a2a718-c591-7ff2-8eac-b8f77623a44d",
          "name": "Mathematical Induction"
        },
        {
          "id": "01a2a718-c591-7ff2-8eac-b8e973dafce4",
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
      "id": "01a2a718-c577-7963-94a6-81c8aef4a97b",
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
  "examTypeId": "01a2a719-c69a-7e11-8785-430da4ede01b",
  "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "name": "Unit test 3 (November)",
  "classId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "startsOn": "2026-11-16",
  "endsOn": "2026-11-19",
  "gradingSchemeId": "01a2a719-c6d4-7cc0-a474-5727ba71983a",
  "subjects": [
    {
      "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapterIds": [
        "01a2a718-c591-7ff2-8eac-b90c0cb8e0b2",
        "01a2a718-c591-7ff2-8eac-b8f77623a44d"
      ]
    },
    {
      "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17"
    },
    {
      "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-18"
    },
    {
      "subjectId": "01a2a718-c573-7ca3-a120-5cbe2705e60f",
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
  "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
  "name": "Unit test 3 (November)",
  "sections": 2
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/marks</code></summary>

Request: `GET /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/marks?sectionId=01a2a718-c4fb-77a2-8c07-470694df6fb6`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
    "name": "Unit test 3 (November 2026)",
    "status": "OPEN",
    "negativeMarks": false
  },
  "section": {
    "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
    "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
  },
  "subjects": [
    {
      "examSubjectId": "01a2a719-c7b5-7903-8355-83d60af7ea87",
      "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a2a718-c591-7ff2-8eac-b90c0cb8e0b2",
          "name": "Matrices"
        },
        {
          "id": "01a2a718-c591-7ff2-8eac-b8f77623a44d",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a2a719-c7b5-7903-8355-83ea7dd0d37c",
      "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a2a719-c7b5-7903-8355-83f5a7effe6d",
      "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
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
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "rollNo": null,
      "marks": {}
    },
    {
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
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

Request: `PUT /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/marks`

```json
{
  "sectionId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
  "entries": [
    {
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
      "status": "PRESENT",
      "marks": 38
    },
    {
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
      "status": "PRESENT",
      "marks": 44
    },
    {
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
      "status": "PRESENT",
      "marks": 29
    },
    {
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
      "status": "PRESENT",
      "marks": 44
    },
    {
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
      "status": "PRESENT",
      "marks": 29
    },
    {
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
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

Request: `POST /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/marks/upload`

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
    "id": "01a2a719-c896-7b63-b969-c94bb67f2383",
    "code": "MKS-0001"
  }
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/results</code></summary>

Request: `GET /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/results?sectionId=01a2a718-c4fb-77a2-8c07-470694df6fb6`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
    "name": "Unit test 3 (November 2026)",
    "status": "OPEN",
    "negativeMarks": false
  },
  "gradingScheme": {
    "id": "01a2a719-c6d4-7cc0-a474-5727ba71983a",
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
      "examSubjectId": "01a2a719-c7b5-7903-8355-83d60af7ea87",
      "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a2a718-c591-7ff2-8eac-b90c0cb8e0b2",
          "name": "Matrices"
        },
        {
          "id": "01a2a718-c591-7ff2-8eac-b8f77623a44d",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a2a719-c7b5-7903-8355-83ea7dd0d37c",
      "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a2a719-c7b5-7903-8355-83f5a7effe6d",
      "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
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
      "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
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
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "admissionNo": "SVJC/26/0001",
      "fullName": "Aarav Reddy",
      "rollNo": "101",
      "section": {
        "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "subjectIds": [
        "01a2a718-c566-7d40-adcf-b65cd871d382",
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
        "01a2a718-c573-7ca3-a120-5cbe2705e60f"
      ],
      "marks": {
        "01a2a718-c566-7d40-adcf-b65cd871d382": {
          "status": "PRESENT",
          "marks": 44
        },
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": {
          "status": "PRESENT",
          "marks": 29
        },
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f": {
          "status": "PRESENT",
          "marks": 47
        },
        "01a2a718-c573-7ca3-a120-5cbe2705e60f": {
          "status": "PRESENT",
          "marks": 37
        }
      },
      "total": 157,
      "maxTotal": 200,
      "percentage": 78.5,
      "result": "PASS",
      "subjectGrades": {
        "01a2a718-c566-7d40-adcf-b65cd871d382": "A2",
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": "C",
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f": "A1",
        "01a2a718-c573-7ca3-a120-5cbe2705e60f": "B1"
      },
      "grade": "B1",
      "gpa": 8,
      "sectionRank": 1,
      "examRank": 1,
      "subjectRanks": {
        "01a2a718-c566-7d40-adcf-b65cd871d382": 1,
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": 2,
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f": 1,
        "01a2a718-c573-7ca3-a120-5cbe2705e60f": 2
      }
    },
    {
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "rollNo": null,
      "section": {
        "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "subjectIds": [
        "01a2a718-c566-7d40-adcf-b65cd871d382",
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
        "01a2a718-c573-7ca3-a120-5cbe2705e60f"
      ],
      "marks": {
        "01a2a718-c566-7d40-adcf-b65cd871d382": {
          "status": "PRESENT",
          "marks": 38
        },
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": {
          "status": "PRESENT",
          "marks": 44
        },
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f": {
          "status": "PRESENT",
          "marks": 29
        },
        "01a2a718-c573-7ca3-a120-5cbe2705e60f": {
          "status": "PRESENT",
          "marks": 30
        }
      },
      "total": 141,
      "maxTotal": 200,
      "percentage": 70.5,
      "result": "PASS",
      "subjectGrades": {
        "01a2a718-c566-7d40-adcf-b65cd871d382": "B1",
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": "A2",
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f": "C",
        "01a2a718-c573-7ca3-a120-5cbe2705e60f": "C"
      },
      "grade": "B2",
      "gpa": 6.75,
      "sectionRank": 2,
      "examRank": 2,
      "subjectRanks": {
        "01a2a718-c566-7d40-adcf-b65cd871d382": 2,
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": 1,
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f": 2,
        "01a2a718-c573-7ca3-a120-5cbe2705e60f": 4
      }
    }
  ]
}
```

</details>

<details><summary><code>PUT /api/v1/exams/{id}/remarks</code></summary>

Request: `PUT /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/remarks`

```json
{
  "sectionId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
  "entries": [
    {
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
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

Request: `POST /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/lock`

Response `200`:

```json
{
  "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
  "status": "LOCKED"
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/overview</code></summary>

Request: `GET /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/overview`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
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
        "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
        "fullName": "Aarav Reddy",
        "admissionNo": "SVJC/26/0001",
        "percentage": 78.5,
        "examRank": 1
      },
      {
        "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
        "fullName": "Bhavya Sharma",
        "admissionNo": "SVJC/26/0002",
        "percentage": 70.5,
        "examRank": 2
      }
    ]
  },
  "byBranch": [
    {
      "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
          "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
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
      "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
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
          "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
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
      "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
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
          "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
          "fullName": "Bhavya Sharma",
          "admissionNo": "SVJC/26/0002",
          "percentage": 70.5,
          "examRank": 2
        }
      ]
    },
    {
      "id": "01a2a718-c508-7052-b96e-a3d937e16c4a",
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
      "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 82,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 73,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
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
      "subjectId": "01a2a718-c573-7ca3-a120-5cbe2705e60f",
      "code": "ENG",
      "name": "English (Paper I)",
      "maxMarks": 50,
      "students": 4,
      "averagePercentage": 71,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 73,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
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

Request: `GET /api/v1/exams?academicYearId=01a2a718-c447-7332-bd35-3235d6c0df72`

Response `200`:

```json
[
  {
    "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
    "name": "Unit test 3 (November 2026)",
    "examType": {
      "name": "Unit test",
      "code": "UT"
    },
    "academicYear": {
      "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "name": "2026-27"
    },
    "appliesTo": {
      "classId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
      "label": "Junior (1st Year) › MPC › Regular (IPE)"
    },
    "branch": {
      "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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

Request: `GET /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2`

Response `200`:

```json
{
  "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
  "name": "Unit test 3 (November 2026)",
  "examType": {
    "id": "01a2a719-c69a-7e11-8785-430da4ede01b",
    "name": "Unit test",
    "code": "UT"
  },
  "academicYear": {
    "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
    "name": "2026-27"
  },
  "appliesTo": {
    "classId": "01a2a718-c48e-70c3-b03e-980c2212fb90",
    "label": "Junior (1st Year) › MPC › Regular (IPE)"
  },
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
    "id": "01a2a719-c6d4-7cc0-a474-5727ba71983a",
    "name": "Board grades (2026)",
    "own": true
  },
  "subjects": [
    {
      "examSubjectId": "01a2a719-c7b5-7903-8355-83d60af7ea87",
      "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a2a718-c591-7ff2-8eac-b90c0cb8e0b2",
          "name": "Matrices"
        },
        {
          "id": "01a2a718-c591-7ff2-8eac-b8f77623a44d",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a2a719-c7b5-7903-8355-83ea7dd0d37c",
      "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a2a719-c7b5-7903-8355-83f5a7effe6d",
      "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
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
      "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "branchName": "KPHB Campus",
      "subjectIds": [
        "01a2a718-c566-7d40-adcf-b65cd871d382",
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
        "01a2a718-c573-7ca3-a120-5cbe2705e60f"
      ],
      "students": 2,
      "marksExpected": 8,
      "marksEntered": 0,
      "canEnter": true
    },
    {
      "id": "01a2a718-c508-7052-b96e-a3d937e16c4a",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "branchName": "KPHB Campus",
      "subjectIds": [
        "01a2a718-c566-7d40-adcf-b65cd871d382",
        "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
        "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
        "01a2a718-c573-7ca3-a120-5cbe2705e60f"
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

Request: `PATCH /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2`

```json
{
  "name": "Unit test 3 (November 2026)"
}
```

Response `200`:

```json
{
  "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
  "updated": true
}
```

</details>

<details><summary><code>DELETE /api/v1/exams/{id}</code></summary>

Request: `DELETE /api/v1/exams/01a2a719-c9fb-7b20-a7ee-7843a76810c2`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/exams/{id}/unlock</code></summary>

Request: `POST /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/unlock`

Response `200`:

```json
{
  "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
  "status": "OPEN"
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/remarks</code></summary>

Request: `GET /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/remarks?sectionId=01a2a718-c4fb-77a2-8c07-470694df6fb6`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
    "name": "Unit test 3 (November 2026)",
    "status": "OPEN"
  },
  "section": {
    "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
    "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
  },
  "canEnter": true,
  "students": [
    {
      "studentId": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "rollNo": null,
      "percentage": 70.5,
      "grade": "B2",
      "result": "PASS",
      "remark": null
    },
    {
      "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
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

Request: `GET /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/uploads`

Response `200`:

```json
[
  {
    "id": "01a2a719-c896-7b63-b969-c94bb67f2383",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "number": 1,
    "examId": "01a2a719-c7b5-7903-8355-83c41a8793f2",
    "fileName": "english.csv",
    "totalRows": 5,
    "savedCount": 4,
    "excludedCount": 1,
    "uploadedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
    "createdAt": "2026-12-24T08:10:14.551Z",
    "code": "MKS-0001",
    "uploadedByName": "Lakshmi Prasad"
  }
]
```

</details>

<details><summary><code>GET /api/v1/marks-uploads/{id}</code></summary>

Request: `GET /api/v1/marks-uploads/01a2a719-c896-7b63-b969-c94bb67f2383`

Response `200`:

```json
{
  "id": "01a2a719-c896-7b63-b969-c94bb67f2383",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "number": 1,
  "examId": "01a2a719-c7b5-7903-8355-83c41a8793f2",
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
  "uploadedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
  "createdAt": "2026-12-24T08:10:14.551Z",
  "code": "MKS-0001",
  "uploadedByName": "Lakshmi Prasad",
  "exam": {
    "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
    "name": "Unit test 3 (November 2026)"
  }
}
```

</details>

<details><summary><code>GET /api/v1/exam-overview</code></summary>

Request: `GET /api/v1/exam-overview?academicYearId=01a2a718-c447-7332-bd35-3235d6c0df72`

Response `200`:

```json
[
  {
    "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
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
    "id": "01a2a719-c69a-7e11-8785-430da4ede01b",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Unit test",
    "code": "UT",
    "description": "Monthly unit test",
    "isActive": true,
    "sortOrder": 1,
    "negativeMarks": false,
    "createdAt": "2026-12-24T08:10:14.043Z",
    "updatedAt": "2026-12-24T08:10:14.043Z",
    "examCount": 0,
    "subjects": []
  },
  {
    "id": "01a2a719-c6a1-7941-9ee9-c9af21927933",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "Quarterly",
    "code": "QTR",
    "description": "Quarterly examination (all subjects)",
    "isActive": true,
    "sortOrder": 2,
    "negativeMarks": false,
    "createdAt": "2026-12-24T08:10:14.050Z",
    "updatedAt": "2026-12-24T08:10:14.063Z",
    "examCount": 0,
    "subjects": []
  },
  {
    "id": "01a2a719-c6bb-7561-b8dd-e7931998af81",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "JEE Mains test",
    "code": "MAINS",
    "description": null,
    "isActive": true,
    "sortOrder": 3,
    "negativeMarks": true,
    "createdAt": "2026-12-24T08:10:14.076Z",
    "updatedAt": "2026-12-24T08:10:14.076Z",
    "examCount": 0,
    "subjects": [
      {
        "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
        "code": "PHY",
        "name": "Physics",
        "maxMarks": 100,
        "passMarks": null
      },
      {
        "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
        "code": "CHE",
        "name": "Chemistry",
        "maxMarks": 100,
        "passMarks": null
      },
      {
        "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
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

Request: `PATCH /api/v1/exam-types/01a2a719-c6a1-7941-9ee9-c9af21927933`

```json
{
  "description": "Quarterly examination (all subjects)"
}
```

Response `200`:

```json
{
  "id": "01a2a719-c6a1-7941-9ee9-c9af21927933",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "name": "Quarterly",
  "code": "QTR",
  "description": "Quarterly examination (all subjects)",
  "isActive": true,
  "sortOrder": 2,
  "negativeMarks": false,
  "createdAt": "2026-12-24T08:10:14.050Z",
  "updatedAt": "2026-12-24T08:10:14.063Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/exam-types/{id}</code></summary>

Request: `DELETE /api/v1/exam-types/01a2a719-c6a8-7b22-be39-244a66baaa18`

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
    "id": "01a2a719-c6d4-7cc0-a474-5727ba71983a",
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

Request: `PATCH /api/v1/grading-schemes/01a2a719-c6d4-7cc0-a474-5727ba71983a`

```json
{
  "name": "Board grades (2026)"
}
```

Response `200`:

```json
{
  "id": "01a2a719-c6d4-7cc0-a474-5727ba71983a",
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

Request: `DELETE /api/v1/grading-schemes/01a2a719-c6dd-71c1-9324-5e3801a68461`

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

Request: `PUT /api/v1/report-card-settings/branches/01a2a718-b9c8-7f83-85d1-883036837c78/signature`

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
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78"
}
```

Response `200`:

A file: `application/pdf`, 5286 bytes, `attachment; filename*=UTF-8''preview.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/report-cards/{studentId}</code></summary>

Request: `GET /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/report-cards/01a2a719-bca7-7203-b7c1-2d28b3bae576`

Response `200`:

A file: `application/pdf`, 3530 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20SVJC_26_0001%20report%20card.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/report-cards</code></summary>

Request: `GET /api/v1/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/report-cards?sectionId=01a2a718-c4fb-77a2-8c07-470694df6fb6`

Response `200`:

A file: `application/pdf`, 5444 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20Junior%20(1st%20Year)%20_%20MPC%20_%20Regular%20(IPE)%20_%20A%20report%20cards.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/consolidated-report-cards</code></summary>

Request: `GET /api/v1/exams/01a2a718-be3f-73d1-9152-2955f2300554/consolidated-report-cards?sectionId=01a2a718-bd28-7451-8a25-f4fa7f97fd25`

Response `200`:

A file: `application/pdf`, 2449 bytes, `attachment; filename*=UTF-8''Half-yearly%20Class%203%20_%20A%20consolidated%20report%20cards.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/consolidated-report-cards/{studentId}</code></summary>

Request: `GET /api/v1/exams/01a2a718-be3f-73d1-9152-2955f2300554/consolidated-report-cards/01a2a718-bd76-7a81-bac4-9539648a3f60`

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
    "branchId": "01a2a718-b9cc-7191-a2a5-6dfd94da99b6",
    "name": "Ameerpet Campus",
    "hasSignature": false,
    "hasStamp": false
  },
  {
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "name": "KPHB Campus",
    "hasSignature": true,
    "hasStamp": false
  }
]
```

</details>

<details><summary><code>GET /api/v1/report-card-settings/branches/{branchId}/{image}</code></summary>

Request: `GET /api/v1/report-card-settings/branches/01a2a718-b9c8-7f83-85d1-883036837c78/signature`

Response `200`:

A file: `image/png`, 70 bytes.

</details>

<details><summary><code>DELETE /api/v1/report-card-settings/branches/{branchId}/{image}</code></summary>

Request: `DELETE /api/v1/report-card-settings/branches/01a2a718-b9c8-7f83-85d1-883036837c78/signature`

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
    "id": "01a2a719-ca3f-7243-8313-cf6fce3eb462",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "EAMCET",
    "code": "EAMCET",
    "stage": "ENTRANCE",
    "isActive": true,
    "sortOrder": 0,
    "createdAt": "2026-12-24T08:10:14.975Z",
    "updatedAt": "2026-12-24T08:10:14.975Z",
    "resultCount": 0,
    "papers": [
      {
        "id": "01a2a719-ca40-71d0-98d9-f882b7264b54",
        "code": "MAT",
        "name": "Maths",
        "maxMarks": 80
      },
      {
        "id": "01a2a719-ca41-7f12-a3b0-950f263bc679",
        "code": "BOT",
        "name": "Botany",
        "maxMarks": 40
      },
      {
        "id": "01a2a719-ca41-7f12-a3b0-952cb46dad9f",
        "code": "ZOO",
        "name": "Zoology",
        "maxMarks": 40
      }
    ]
  },
  {
    "id": "01a2a719-ca3b-7d61-9b86-b986966e2476",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "JEE Advanced",
    "code": "JEE-ADV",
    "stage": "ENTRANCE",
    "isActive": true,
    "sortOrder": 0,
    "createdAt": "2026-12-24T08:10:14.972Z",
    "updatedAt": "2026-12-24T08:10:14.972Z",
    "resultCount": 0,
    "papers": [
      {
        "id": "01a2a719-ca3c-7e63-a95f-23a937102541",
        "code": "MAT",
        "name": "Maths",
        "maxMarks": 120
      },
      {
        "id": "01a2a719-ca3d-7a53-ad59-f53756d6eaa2",
        "code": "PHY",
        "name": "Physics",
        "maxMarks": 120
      },
      {
        "id": "01a2a719-ca3d-7a53-ad59-f55cc9c3d613",
        "code": "CHE",
        "name": "Chemistry",
        "maxMarks": 120
      }
    ]
  },
  {
    "id": "01a2a719-ca36-76d2-8b53-e1afdfea2fcc",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "name": "JEE Main",
    "code": "JEE-MAIN",
    "stage": "ENTRANCE",
    "isActive": true,
    "sortOrder": 0,
    "createdAt": "2026-12-24T08:10:14.966Z",
    "updatedAt": "2026-12-24T08:10:14.966Z",
    "resultCount": 0,
    "papers": [
      {
        "id": "01a2a719-ca38-7281-b9d4-540f27851ddd",
        "code": "MAT",
        "name": "Maths",
        "maxMarks": 100
      },
      {
        "id": "01a2a719-ca38-7281-b9d4-542fa35e865d",
        "code": "PHY",
        "name": "Physics",
        "maxMarks": 100
      },
      {
        "id": "01a2a719-ca39-7802-b856-513de77d3dd6",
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
  "typeId": "01a2a719-ca1d-7be3-9f03-0fe46e000418",
  "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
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

Request: `GET /api/v1/public-exam-results?academicYearId=01a2a718-c447-7332-bd35-3235d6c0df72&typeId=01a2a719-ca1d-7be3-9f03-0fe46e000418`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a2a719-ca7c-7792-b092-ac9ff226c418",
      "type": {
        "id": "01a2a719-ca1d-7be3-9f03-0fe46e000418",
        "name": "Jr Inter IPE",
        "code": "JR-IPE",
        "stage": "FIRST_YEAR"
      },
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "hallTicket": "2658101234",
      "applicationNo": null,
      "marks": [
        {
          "id": "01a2a719-ca1f-7ee0-a6b1-d458d115e2e3",
          "code": "SAN",
          "name": "Sanskrit",
          "maxMarks": 100,
          "marks": 96
        },
        {
          "id": "01a2a719-ca20-7681-8985-169cbb4f510e",
          "code": "ENG",
          "name": "English",
          "maxMarks": 100,
          "marks": 91
        },
        {
          "id": "01a2a719-ca21-7e92-af11-528297389a31",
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
        "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
        "fullName": "Aarav Reddy",
        "admissionNo": "SVJC/26/0001"
      },
      "academicYear": "2026-27",
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "createdAt": "2026-12-24T08:10:15.037Z"
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

</details>

<details><summary><code>GET /api/v1/progress-reports/{studentId}</code></summary>

Request: `GET /api/v1/progress-reports/01a2a719-bca7-7203-b7c1-2d28b3bae576?from=2026-06-01&to=2027-03-31`

Response `200`:

```json
{
  "organizationName": "Sri Vidya Junior College",
  "student": {
    "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
    "fullName": "Aarav Reddy Reddy",
    "admissionNo": "SVJC/26/0001",
    "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "academicYear": "2026-27",
    "rollNo": "101",
    "branch": "KPHB Campus",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "parentName": "Srinivas Reddy"
  },
  "period": {
    "from": "2026-06-01",
    "to": "2027-03-31"
  },
  "examTypes": [
    {
      "type": {
        "id": "01a2a719-c69a-7e11-8785-430da4ede01b",
        "name": "Unit test",
        "code": "UT"
      },
      "subjects": [
        {
          "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
          "code": "MATH1A",
          "name": "Mathematics IA"
        },
        {
          "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
          "code": "PHY",
          "name": "Physics"
        },
        {
          "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
          "code": "CHE",
          "name": "Chemistry"
        }
      ],
      "exams": [
        {
          "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
          "name": "Unit test 3 (November 2026)",
          "date": "2026-11-16",
          "marks": {
            "01a2a718-c566-7d40-adcf-b65cd871d382": {
              "status": "PRESENT",
              "marks": 44
            },
            "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": {
              "status": "PRESENT",
              "marks": 29
            },
            "01a2a718-c56f-7380-8d24-1007e9bb6c1f": {
              "status": "PRESENT",
              "marks": 47
            },
            "01a2a718-c573-7ca3-a120-5cbe2705e60f": {
              "status": "PRESENT",
              "marks": 37
            }
          },
          "subjectRanks": {
            "01a2a718-c566-7d40-adcf-b65cd871d382": 1,
            "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": 2,
            "01a2a718-c56f-7380-8d24-1007e9bb6c1f": 1,
            "01a2a718-c573-7ca3-a120-5cbe2705e60f": 2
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
        "id": "01a2a719-ca7c-7792-b092-ac9ff226c418",
        "type": {
          "id": "01a2a719-ca1d-7be3-9f03-0fe46e000418",
          "name": "Jr Inter IPE",
          "code": "JR-IPE",
          "stage": "FIRST_YEAR"
        },
        "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "hallTicket": "2658101234",
        "applicationNo": null,
        "marks": [
          {
            "id": "01a2a719-ca1f-7ee0-a6b1-d458d115e2e3",
            "code": "SAN",
            "name": "Sanskrit",
            "maxMarks": 100,
            "marks": 96
          },
          {
            "id": "01a2a719-ca20-7681-8985-169cbb4f510e",
            "code": "ENG",
            "name": "English",
            "maxMarks": 100,
            "marks": 91
          },
          {
            "id": "01a2a719-ca21-7e92-af11-528297389a31",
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

Request: `GET /api/v1/progress-reports/01a2a719-bca7-7203-b7c1-2d28b3bae576/pdf?from=2026-06-01&to=2027-03-31`

Response `200`:

A file: `application/pdf`, 4237 bytes, `attachment; filename*=UTF-8''SVJC_26_0001%20progress%20report.pdf`.

</details>

<details><summary><code>GET /api/v1/progress-reports</code></summary>

Request: `GET /api/v1/progress-reports?sectionId=01a2a718-c4fb-77a2-8c07-470694df6fb6&academicYearId=01a2a718-c447-7332-bd35-3235d6c0df72&from=2026-06-01&to=2027-03-31`

Response `200`:

A file: `application/pdf`, 9379 bytes, `attachment; filename*=UTF-8''A%20progress%20reports.pdf`.

</details>

<details><summary><code>POST /api/v1/marks-report</code></summary>

Request: `POST /api/v1/marks-report`

```json
{
  "studentIds": [
    "01a2a719-bca7-7203-b7c1-2d28b3bae576",
    "01a2a719-bcd8-70f2-bcb9-959e72a06727"
  ],
  "examTypeIds": [
    "01a2a719-c69a-7e11-8785-430da4ede01b"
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
      "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
      "name": "Unit test 3 (November 2026)",
      "date": "2026-11-16",
      "type": {
        "id": "01a2a719-c69a-7e11-8785-430da4ede01b",
        "name": "Unit test",
        "code": "UT",
        "sortOrder": 1
      },
      "subjects": [
        {
          "subjectId": "01a2a718-c566-7d40-adcf-b65cd871d382",
          "code": "MATH1A",
          "name": "Mathematics IA",
          "maxMarks": 50
        },
        {
          "subjectId": "01a2a718-c56b-7e41-80ac-b3bf34f19eeb",
          "code": "PHY",
          "name": "Physics",
          "maxMarks": 50
        },
        {
          "subjectId": "01a2a718-c56f-7380-8d24-1007e9bb6c1f",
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
      "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
      "fullName": "Aarav Reddy",
      "admissionNo": "SVJC/26/0001",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "attended": 1,
      "absent": 0,
      "results": {
        "01a2a719-c7b5-7903-8355-83c41a8793f2": {
          "marks": {
            "01a2a718-c566-7d40-adcf-b65cd871d382": {
              "status": "PRESENT",
              "marks": 44
            },
            "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": {
              "status": "PRESENT",
              "marks": 29
            },
            "01a2a718-c56f-7380-8d24-1007e9bb6c1f": {
              "status": "PRESENT",
              "marks": 47
            },
            "01a2a718-c573-7ca3-a120-5cbe2705e60f": {
              "status": "PRESENT",
              "marks": 37
            }
          },
          "subjectRanks": {
            "01a2a718-c566-7d40-adcf-b65cd871d382": 1,
            "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": 2,
            "01a2a718-c56f-7380-8d24-1007e9bb6c1f": 1,
            "01a2a718-c573-7ca3-a120-5cbe2705e60f": 2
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
      "id": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
      "fullName": "Bhavya Sharma",
      "admissionNo": "SVJC/26/0002",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "attended": 1,
      "absent": 0,
      "results": {
        "01a2a719-c7b5-7903-8355-83c41a8793f2": {
          "marks": {
            "01a2a718-c566-7d40-adcf-b65cd871d382": {
              "status": "PRESENT",
              "marks": 38
            },
            "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": {
              "status": "PRESENT",
              "marks": 44
            },
            "01a2a718-c56f-7380-8d24-1007e9bb6c1f": {
              "status": "PRESENT",
              "marks": 29
            },
            "01a2a718-c573-7ca3-a120-5cbe2705e60f": {
              "status": "PRESENT",
              "marks": 30
            }
          },
          "subjectRanks": {
            "01a2a718-c566-7d40-adcf-b65cd871d382": 2,
            "01a2a718-c56b-7e41-80ac-b3bf34f19eeb": 1,
            "01a2a718-c56f-7380-8d24-1007e9bb6c1f": 2,
            "01a2a718-c573-7ca3-a120-5cbe2705e60f": 4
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
  "id": "01a2a719-ca4e-7dd3-99fd-d0c5ddc6514a"
}
```

</details>

<details><summary><code>PATCH /api/v1/public-exam-types/{id}</code></summary>

Request: `PATCH /api/v1/public-exam-types/01a2a719-ca4e-7dd3-99fd-d0c5ddc6514a`

```json
{
  "name": "National Science Olympiad"
}
```

Response `200`:

```json
{
  "id": "01a2a719-ca4e-7dd3-99fd-d0c5ddc6514a"
}
```

</details>

<details><summary><code>DELETE /api/v1/public-exam-types/{id}</code></summary>

Request: `DELETE /api/v1/public-exam-types/01a2a719-ca4e-7dd3-99fd-d0c5ddc6514a`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>DELETE /api/v1/public-exam-results/{id}</code></summary>

Request: `DELETE /api/v1/public-exam-results/01a2a719-ca7c-7792-b092-ac9ff226c418`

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

Request: `POST /api/v1/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/portal-access`

```json
{
  "for": "GUARDIAN",
  "guardianId": "01a2a719-bcaa-78a0-9f7e-6cf468b01540",
  "email": "srinivas.reddy@example.com",
  "password": "Parent@123"
}
```

Response `201`:

```json
{
  "id": "01a2a719-bf5c-7c82-9c66-e21b546a7f60",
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
      "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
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

Request: `GET /api/v1/portal/students/01a2a719-bca7-7203-b7c1-2d28b3bae576`

Response `200`:

```json
{
  "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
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

Request: `GET /api/v1/portal/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/attendance?from=2026-12-01&to=2026-12-24`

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
    "ON_LEAVE": 0,
    "HOLIDAY": 0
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

Request: `POST /api/v1/portal/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/leave-requests`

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
  "id": "01a2a719-cd0b-7e90-85a5-c08a32703e0b",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "person": "STUDENT",
  "studentId": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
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
  "createdAt": "2026-12-24T08:10:15.691Z"
}
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/exams</code></summary>

Request: `GET /api/v1/portal/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/exams`

Response `200`:

```json
[
  {
    "exam": {
      "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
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

Request: `GET /api/v1/portal/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/exams/01a2a719-c7b5-7903-8355-83c41a8793f2`

Response `200`:

```json
{
  "exam": {
    "id": "01a2a719-c7b5-7903-8355-83c41a8793f2",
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

Request: `GET /api/v1/portal/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/exams/01a2a719-c7b5-7903-8355-83c41a8793f2/report-card`

Response `200`:

A file: `application/pdf`, 2931 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20SVJC_26_0001%20report%20card.pdf`.

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/documents</code></summary>

Request: `GET /api/v1/portal/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/documents`

Response `200`:

```json
[
  {
    "id": "01a2a719-beb7-74c0-ad63-4733ea652465",
    "status": "VERIFIED",
    "note": "Original seen",
    "uploadedByName": "Lakshmi Prasad",
    "verifiedByName": "Lakshmi Prasad",
    "verifiedAt": "2026-12-24T08:10:12.059Z",
    "createdAt": "2026-12-24T08:10:12.023Z",
    "documentType": {
      "id": "01a2a719-bc66-7d31-88dd-6f1d1cf05f2c",
      "name": "Transfer certificate",
      "visibleInPortal": true
    },
    "file": {
      "id": "01a2a719-beb3-7352-8a6a-5e03e99d0b98",
      "originalName": "transfer-certificate.pdf",
      "mimeType": "application/pdf",
      "sizeBytes": 125
    }
  }
]
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/exams/{examId}/consolidated-report-card</code></summary>

Request: `GET /api/v1/portal/students/01a2a718-bd76-7a81-bac4-9539648a3f60/exams/01a2a718-be3f-73d1-9152-2955f2300554/consolidated-report-card`

Response `200`:

A file: `application/pdf`, 2449 bytes, `attachment; filename*=UTF-8''Half-yearly%20LF-101%20report%20card.pdf`.

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/documents/{docId}/file</code></summary>

Request: `GET /api/v1/portal/students/01a2a719-bca7-7203-b7c1-2d28b3bae576/documents/01a2a719-beb7-74c0-ad63-4733ea652465/file`

Response `200`:

A file: `application/pdf`, 125 bytes, `attachment; filename*=UTF-8''transfer-certificate.pdf`.

</details>

<details><summary><code>DELETE /api/v1/students/{id}/portal-access/{userId}</code></summary>

Request: `DELETE /api/v1/students/01a2a719-bcd8-70f2-bcb9-959e72a06727/portal-access/01a2a719-bfb0-7401-a761-9fced66d6374`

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

Request: `GET /api/v1/promotions/preview?branchId=01a2a718-b9c8-7f83-85d1-883036837c78&fromYearId=01a2a718-c447-7332-bd35-3235d6c0df72&toYearId=01a2a718-c452-7180-b824-ae305fea49e0`

Response `200`:

```json
{
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "name": "KPHB Campus"
  },
  "fromYear": {
    "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
    "name": "2026-27"
  },
  "toYear": {
    "id": "01a2a718-c452-7180-b824-ae305fea49e0",
    "name": "2027-28 (planned)"
  },
  "rows": [
    {
      "from": {
        "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "suggestion": {
        "kind": "section",
        "sectionId": "01a2a718-c531-7a31-87a7-8cd9bbcca8e6"
      },
      "nextPlace": {
        "id": "01a2a718-c491-7040-84b4-170f557eca19",
        "label": "Senior (2nd Year) › MPC › Regular (IPE)"
      },
      "yearClassId": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
      "nextYearClassId": "01a2a718-b9c4-7cb3-b3df-2ca6f01304e0",
      "section": {
        "name": "A",
        "code": "A"
      },
      "students": [
        {
          "id": "01a2a719-bca7-7203-b7c1-2d28b3bae576",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "rollNo": "101"
        },
        {
          "id": "01a2a719-bcd8-70f2-bcb9-959e72a06727",
          "fullName": "Bhavya Sharma",
          "admissionNo": "SVJC/26/0002",
          "rollNo": null
        }
      ],
      "alreadyPlaced": 0
    },
    {
      "from": {
        "id": "01a2a718-c508-7052-b96e-a3d937e16c4a",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)"
      },
      "suggestion": {
        "kind": "choose"
      },
      "nextPlace": {
        "id": "01a2a718-c491-7040-84b4-170f557eca19",
        "label": "Senior (2nd Year) › MPC › Regular (IPE)"
      },
      "yearClassId": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
      "nextYearClassId": "01a2a718-b9c4-7cb3-b3df-2ca6f01304e0",
      "section": {
        "name": "B (English medium)",
        "code": "B"
      },
      "students": [
        {
          "id": "01a2a719-be6b-71d1-84ed-433f81661c6a",
          "fullName": "Gopi Krishna",
          "admissionNo": "SVJC/26/0007",
          "rollNo": "21"
        },
        {
          "id": "01a2a719-bd08-7ae2-a1db-d432ad867dd0",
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
      "id": "01a2a718-c516-79f0-9f78-ef686b13ba21",
      "label": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "yearClassId": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
      "yearLabel": "Junior (1st Year)"
    },
    {
      "id": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "yearClassId": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
      "yearLabel": "Junior (1st Year)"
    },
    {
      "id": "01a2a718-c508-7052-b96e-a3d937e16c4a",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "yearClassId": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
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
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
  "fromYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
  "toYearId": "01a2a718-c452-7180-b824-ae305fea49e0",
  "mapping": [
    {
      "fromSectionId": "01a2a718-c4fb-77a2-8c07-470694df6fb6",
      "toSectionId": "01a2a718-c531-7a31-87a7-8cd9bbcca8e6"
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
  "runId": "01a2a719-cdc6-7753-9ce7-e190e8fb2528"
}
```

</details>

<details><summary><code>GET /api/v1/promotions</code></summary>

Request: `GET /api/v1/promotions?branchId=01a2a718-b9c8-7f83-85d1-883036837c78`

Response `200`:

```json
[
  {
    "id": "01a2a719-cdc6-7753-9ce7-e190e8fb2528",
    "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
    "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
    "fromYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
    "toYearId": "01a2a718-c452-7180-b824-ae305fea49e0",
    "promoted": 2,
    "completed": 0,
    "createdBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
    "createdAt": "2026-12-24T08:10:15.879Z",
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

Request: `POST /api/v1/promotions/01a2a719-cdc6-7753-9ce7-e190e8fb2528/undo`

Response `200`:

```json
{
  "undone": 2
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/leave</code></summary>

Request: `POST /api/v1/students/01a2a719-bd6a-7dd1-8cf6-994112bdb33e/leave`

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
  "id": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdAt": "2026-12-24T08:10:11.690Z",
  "updatedAt": "2026-12-24T08:10:12.384Z",
  "guardians": [
    {
      "id": "01a2a719-bd6e-70b0-9421-53778d974201",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "guardianId": "01a2a719-bd6c-74e3-b2b1-e97c9414af04",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a719-bd6c-74e3-b2b1-e97c9414af04",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "fullName": "Krishna Varma",
        "phone": "9000000005",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T08:10:11.693Z",
        "updatedAt": "2026-12-24T08:10:11.693Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a719-bd6a-7dd1-8cf6-9966d41dfa8c",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "classId": "01a2a718-c516-79f0-9f78-ef686b13ba21",
      "rollNo": null,
      "status": "LEFT",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-08-31T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-24T08:10:11.690Z",
      "updatedAt": "2026-12-24T08:10:12.383Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a718-c4ac-77e1-be3f-49aee78ebdd1",
          "name": "IIT-JEE Integrated",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a719-c021-7751-b534-c16fc7b5d360",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "fromStatus": "ACTIVE",
      "toStatus": "TRANSFERRED",
      "effectiveOn": "2026-08-31T00:00:00.000Z",
      "reason": "Moved to Vijayawada",
      "destination": "Vijayawada",
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:12.386Z"
    },
    {
      "id": "01a2a719-bd6a-7dd1-8cf6-9955c6d43655",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:11.690Z"
    }
  ],
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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

Request: `POST /api/v1/students/01a2a719-bd6a-7dd1-8cf6-994112bdb33e/readmit`

```json
{
  "effectiveOn": "2026-09-15",
  "reason": "Came back"
}
```

Response `200`:

```json
{
  "id": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
  "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
  "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
  "createdAt": "2026-12-24T08:10:11.690Z",
  "updatedAt": "2026-12-24T08:10:12.417Z",
  "guardians": [
    {
      "id": "01a2a719-bd6e-70b0-9421-53778d974201",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "guardianId": "01a2a719-bd6c-74e3-b2b1-e97c9414af04",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a2a719-bd6c-74e3-b2b1-e97c9414af04",
        "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
        "fullName": "Krishna Varma",
        "phone": "9000000005",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-24T08:10:11.693Z",
        "updatedAt": "2026-12-24T08:10:11.693Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a2a719-bd6a-7dd1-8cf6-9966d41dfa8c",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "academicYearId": "01a2a718-c447-7332-bd35-3235d6c0df72",
      "branchId": "01a2a718-b9c8-7f83-85d1-883036837c78",
      "classId": "01a2a718-c516-79f0-9f78-ef686b13ba21",
      "rollNo": null,
      "status": "LEFT",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-08-31T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-24T08:10:11.690Z",
      "updatedAt": "2026-12-24T08:10:12.383Z",
      "academicYear": {
        "id": "01a2a718-c447-7332-bd35-3235d6c0df72",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "path": [
        {
          "id": "01a2a718-b9c2-7502-9fc1-26eb1c01f18d",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a2a718-c48d-7311-b40e-db290b7f36a7",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a2a718-c4ac-77e1-be3f-49aee78ebdd1",
          "name": "IIT-JEE Integrated",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a2a719-c042-7d23-bc4e-61c589ab90f6",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "fromStatus": "TRANSFERRED",
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-09-15T00:00:00.000Z",
      "reason": "Came back",
      "destination": null,
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:12.418Z"
    },
    {
      "id": "01a2a719-c021-7751-b534-c16fc7b5d360",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "fromStatus": "ACTIVE",
      "toStatus": "TRANSFERRED",
      "effectiveOn": "2026-08-31T00:00:00.000Z",
      "reason": "Moved to Vijayawada",
      "destination": "Vijayawada",
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:12.386Z"
    },
    {
      "id": "01a2a719-bd6a-7dd1-8cf6-9955c6d43655",
      "organizationId": "01a2a718-b93d-7713-8f7c-44f221b44b8c",
      "studentId": "01a2a719-bd6a-7dd1-8cf6-994112bdb33e",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a2a718-b99a-79d3-a454-9ebf8f34123b",
      "changedAt": "2026-12-24T08:10:11.690Z"
    }
  ],
  "branch": {
    "id": "01a2a718-b9c8-7f83-85d1-883036837c78",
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
