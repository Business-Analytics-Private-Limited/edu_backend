# EduPlatform API reference

Every endpoint of the API, who may call it, and a real sample response. The same list is in
two files you can import:

- [`EduPlatform.postman_collection.json`](EduPlatform.postman_collection.json): **Postman** → Import. Set `baseUrl`, run *Login → Log in*, and the token is used by every request. Each request has its sample response saved as an example.
- [`openapi.json`](openapi.json): **Swagger / OpenAPI 3**. Open it in https://editor.swagger.io, import it into Postman or Insomnia, or generate a client. The running gateway serves the same document (without the examples) at http://localhost:3000/api/docs.

All calls go to the gateway (`http://localhost:3000`). Send `Authorization: Bearer <accessToken>` from a login. Errors look like
`{ "statusCode": 403, "message": "You don't have permission to do this", "error": "Forbidden" }`.
Ids are UUIDv7, dates are `YYYY-MM-DD`, times are ISO 8601 in UTC. Lists in the samples are cut to three rows.

**217 endpoints** in 17 areas. To record the samples again: see [How these files are made](#how-these-files-are-made).

## Contents

- [Login](#login) (9)
- [Super admin](#super-admin) (16)
- [Super admin: predefined roles](#super-admin-predefined-roles) (6)
- [Organization](#organization) (7)
- [Organization: users](#organization-users) (9)
- [Organization: roles](#organization-roles) (7)
- [Organization: audit log](#organization-audit-log) (1)
- [Academic](#academic) (36)
- [Students](#students) (23)
- [Students: documents](#students-documents) (11)
- [Attendance](#attendance) (10)
- [Attendance setup](#attendance-setup) (13)
- [Attendance: staff and leave](#attendance-staff-and-leave) (10)
- [Attendance: devices, imports, alerts](#attendance-devices-imports-alerts) (14)
- [Attendance: device API](#attendance-device-api) (5)
- [Evaluation](#evaluation) (31)
- [Portal](#portal) (9)

## Login

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `POST` | `/api/v1/auth/super-admin/login` | Log in as the super admin | Anyone (no login) |
| `POST` | `/api/v1/auth/login` | Log in (staff, parents, students) | Anyone (no login) |
| `GET` | `/api/v1/auth/me` | Who is logged in, with permissions and modules | Any logged-in user |
| `POST` | `/api/v1/auth/change-password` | Change your password | Any logged-in user |
| `POST` | `/api/v1/auth/logout` | Log out (ends this session) | Any logged-in user |
| `POST` | `/api/v1/auth/two-factor/setup` | Start two-factor setup (super admin) | Platform super admin |
| `GET` | `/api/v1/auth/two-factor/pending` | QR code and secret for the authenticator app | Platform super admin |
| `POST` | `/api/v1/auth/two-factor/enable` | Turn two-factor login on | Platform super admin |
| `POST` | `/api/v1/auth/two-factor/disable` | Turn two-factor login off | Platform super admin |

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
    "id": "01a24075-fbda-7ca0-8e0f-bb6e649fdb51",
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

<details><summary><code>POST /api/v1/auth/login</code></summary>

Request: `POST /api/v1/auth/login`

```json
{
  "email": "admin@littleflower.example",
  "password": "Admin@12345"
}
```

Response `200`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5…",
  "user": {
    "id": "01a24076-1828-7960-a3a5-3e70319fc847",
    "name": "Mary Joseph",
    "email": "admin@littleflower.example",
    "type": "user",
    "kind": "staff",
    "organization": {
      "id": "01a24076-17bd-7451-9740-e81dafee8ff8",
      "name": "Little Flower High School"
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
  "id": "01a24075-fbda-7ca0-8e0f-bb6e649fdb51",
  "name": "Super Admin",
  "email": "superadmin@eduplatform.local",
  "sessionId": "315a633a-488b-4254-a3b7-de2a4cf1fc47",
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
  "secret": "JNZBQVKVHYJXCOCE",
  "otpauthUrl": "otpauth://totp/EduPlatform:superadmin%40eduplatform.local?secret=JNZBQVKVHYJXCOCE&period=30&digits=6&algorithm=SHA1&issuer=EduPlatform",
  "qrCode": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOQAAADkCAYAAACIV4iNAAAAAklEQVR4AewaftIAAAwvSURBVO3BQW7s2pLAQFLw/rfM9jBHBxBU5av/OiPsF2utV7hYa73GxVrrNS7WWq9xsdZ6jYu11mtcrLVe42Kt9RoXa63XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Gj88pPKXKk5UTipOVJ6omFTuqHhC5ZMqTlSeqJhUpooTlaliUvlLFU9crLVe42Kt9RoXa63X+OHDKj5J5Y6KE5U7Kk5UJpWp4g6Vk4pJZaq4Q2WqmFTuqJhUTlROVD6p4pNUPulirfUaF2ut17hYa73GD1+mckfFHSonFXdUTCpTxUnFJ1X8JZU7Kk4qJpWp4g6VT1K5o+KbLtZar3Gx1nqNi7XWa/zwH1MxqZxU3KFyh8pUcYfKScWk8kTFpDJVTCpTxUnFpHJScVLxX3Kx1nqNi7XWa1ystV7jh/9nKiaVqeKOipOKSeWkYlI5UbmjYlKZVP5SxaRyUvFfdrHWeo2LtdZrXKy1XuOHL6v4SypTxTepTBUnFZPKHRV3qJxU3KFyonJSMamcqEwVn1TxJhdrrde4WGu9xsVa6zV++DCVf6liUpkqnqiYVE5UpopPUpkq7lCZKiaVqWJSmSomlTsqJpUTlaniROXNLtZar3Gx1nqNi7XWa/zwUMWbVUwqU8UdKlPFScWkcqJyR8UdKicqf6liUpkqnqj4X3Kx1nqNi7XWa1ystV7DfvGAylQxqXxSxR0qd1ScqNxRMalMFZPKX6qYVO6oOFG5o2JSuaNiUvmkim+6WGu9xsVa6zUu1lqvYb/4IJU7KiaVqeJEZaqYVKaKSeWk4gmVqWJSmSqeUJkq7lB5ouIOlZOKSeWkYlI5qZhUpopJZar4pIu11mtcrLVe42Kt9Rr2iy9SmSruUJkqJpWpYlI5qfgklZOKE5U7KiaVk4pJZap4QuWOihOVT6qYVKaKO1Smiicu1lqvcbHWeo2LtdZr/PCQyh0qU8WkMlVMKp+k8kTFVHGHyidVfJPKScUdKlPFVDGpPKHyZhdrrde4WGu9xsVa6zV+eKjiDpVJZaqYVKaKJypOVD5J5aTiCZWp4o6KSWWqOKmYVKaKSeUOlaliUpkqJpWp4gmVb7pYa73GxVrrNS7WWq/xwz9WcVJxojJVTBWTylRxR8UTFScqU8UTKndUTCpPqJxUnFRMKicqT6jcUfFJF2ut17hYa73GxVrrNewXf0hlqjhROak4UZkqJpWp4g6VqWJSOam4Q+Wk4kTliYo7VE4qJpWp4kRlqrhDZao4UTmpeOJirfUaF2ut17hYa72G/eKLVJ6oOFGZKp5QmSr+kspUMamcVEwqU8UdKicVk8odFScqU8UdKt9U8UkXa63XuFhrvcbFWus17BcfpPK/pOJE5Y6KSeWk4g6VOyomlaliUjmp+CSVqeJE5aRiUjmpOFE5qfiki7XWa1ystV7jYq31GvaLD1KZKk5UpooTlaliUrmj4g6VOypOVE4q/iWVk4pJZaqYVKaKT1K5o+IOlaniky7WWq9xsdZ6jYu11mv88JDKVHGicofKN6lMFU9U3FFxh8onVUwqJxUnFZPKVDGpPFExVZyonKhMFVPFN12stV7jYq31GhdrrdewX3yRylTxhMpUcaLyRMWJylTxTSpTxRMqT1TcoTJVTCpTxRMqd1TcoTJVPHGx1nqNi7XWa1ystV7DfvFBKndUnKjcUTGpTBVPqNxRMan8pYpJ5aTiDpWTihOVqeJE5aTiRGWqOFG5o+KJi7XWa1ystV7jYq31Gj98WcWJylQxVTxRcYfKVDFVnKg8UXGiclJxUjGpTCp3VNyhMlVMKlPFScUnqUwVk8o3Xay1XuNirfUaF2ut17BfPKAyVZyo/KWKO1Smim9S+ZcqnlCZKiaVqWJSmSomlaliUvmmihOVqeKJi7XWa1ystV7jYq31Gj88VDGpTBVTxaQyVdyhMlVMKt+kMlWcqEwVJypTxR0qU8WkMlVMKneoTBUnFZPKExV3qEwVJyrfdLHWeo2LtdZrXKy1XuOHh1ROVJ5QmSruqLhDZVI5qThRmSomlaniDpWp4kRlqphUpopJZao4UfmXVKaKE5U7Kj7pYq31Ghdrrde4WGu9xg8PVUwqU8WkckfFEyonFXdUnKhMFZPKVPFExTepnKhMFVPFHSpTxRMVT1RMKt90sdZ6jYu11mtcrLVe44eHVO6omFQmlb+k8iYqJypPVNxRMamcqNxRcaIyVZyofJLKVDGpTBVPXKy1XuNirfUaF2ut1/jhwyqeqDhRmSomlZOKJ1ROKk4qJpWpYlJ5ouJEZaqYVKaKSeWk4psqJpWpYlKZKiaVqWJS+aaLtdZrXKy1XuNirfUaPzxUcYfKicodKlPFHSp3VEwqk8pJxVTxl1SmikllqphUpooTlaliUpkqJpVJZap4QmWq+Jcu1lqvcbHWeo2LtdZr2C8+SOWTKiaVqeJE5Y6KE5WpYlJ5ouIOlZOKJ1SmihOVk4pJZaqYVKaKT1K5o+KbLtZar3Gx1nqNi7XWa/zwkMpJxaQyVUwqk8pUcaJyUjGp3FFxUnGHyh0qn6RyUjGpnFRMKneoTBWTyknFExUnKicVT1ystV7jYq31Ghdrrdf44cMqJpUnKiaVOyomlSdUpooTlU+qmFROVE4qJpWTijsqJpWpYlI5qfikiknlX7pYa73GxVrrNS7WWq/xwx+rmFSmikllqrhDZaqYVCaVqWKqmFSmipOKSeVE5aTiCZWp4kTliYpJZaqYVKaKJ1ROKiaVqWJS+aSLtdZrXKy1XuNirfUa9osPUpkqTlROKiaVb6o4UZkqJpWp4ptUvqniROWOiidUTiomlaniRGWqmFSmik+6WGu9xsVa6zUu1lqv8cM/VnGiclIxqTyhMlVMFZPKJ6mcVEwVk8pUcaIyVUwqT1TcofJNKk9UTCpTxRMXa63XuFhrvcbFWus1fvgylaliUpkqpopJ5YmKO1ROKu5QmSpOKu6omFSmihOVqWJSOak4UXmiYlKZVKaKT1KZKj7pYq31Ghdrrde4WGu9hv3iAZUnKiaVJyqeUJkqTlROKiaVJyomlZOKSWWqmFSmim9S+aaKSeWJikllqnjiYq31Ghdrrde4WGu9xg8PVdyhMqmcVEwqn6QyVTxRMak8UTGpTBVPqJyoTBWTylTxSRWTylRxonJS8SYXa63XuFhrvcbFWus1fvgwlaliqjhRmVSeUJkqpopvqphUpooTlaniDpWp4kRlqvimikllUrlD5aTikyo+6WKt9RoXa63XuFhrvYb94oNU7qh4QmWqmFTuqJhUTio+SWWqmFSmiknlpGJSmSomlScq3kRlqnhCZap44mKt9RoXa63XuFhrvYb94gGVOyruUPmkijtUpopJZaqYVKaKSeUvVbyJylQxqbxJxaQyVTxxsdZ6jYu11mtcrLVew37xP0xlqphUTiruUJkqJpWpYlKZKiaVk4o7VKaKE5WTiidU7qiYVE4q7lC5o+KbLtZar3Gx1nqNi7XWa/zwkMpfqpgqJpWTikllqjipuEPljopJ5URlqnii4kTlkypOVKaKSeVEZar4JJWp4omLtdZrXKy1XuNirfUaP3xYxSepnKhMFU+oTBWTylTxhMpUcUfFHSonFZPKVDGpTBUnKk+o3FHxTRWfdLHWeo2LtdZrXKy1XuOHL1O5o+IJlU9SmSo+qWJSOVF5ouIJlaliUpkqTlROKk5UJpUnKk5UpopPulhrvcbFWus1LtZar/HDf0zFpPJExaQyVUwVT1RMKlPFicqJyknFVPGEylQxqUwVk8pUcVJxonKiclIxqUwVT1ystV7jYq31Ghdrrdf44T9G5Y6KSeUOlaliUjmpmFROVE4qJpWTikllqrijYlKZVE5UpopJ5UTljopJ5UTlmy7WWq9xsdZ6jYu11mv88GUV31RxonJHxaQyVUwqk8pJxUnFHSqTyknFScWkMlWcqEwVk8pU8UkVk8onVUwqn3Sx1nqNi7XWa1ystV7jhw9T+UsqU8UdKicVd1TcoXJHxUnFicpUMal8U8UnVUwqU8UdFZPKpPJNF2ut17hYa73GxVrrNewXa61XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Ghdrrde4WGu9xsVa6zUu1lqvcbHWeo2LtdZrXKy1XuNirfUa/wcXDanw1SpjIgAAAABJRU5ErkJggg=="
}
```

</details>

<details><summary><code>GET /api/v1/auth/two-factor/pending</code></summary>

Request: `GET /api/v1/auth/two-factor/pending`

Response `200`:

```json
{
  "secret": "JNZBQVKVHYJXCOCE",
  "otpauthUrl": "otpauth://totp/EduPlatform:superadmin%40eduplatform.local?secret=JNZBQVKVHYJXCOCE&period=30&digits=6&algorithm=SHA1&issuer=EduPlatform",
  "qrCode": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOQAAADkCAYAAACIV4iNAAAAAklEQVR4AewaftIAAAwvSURBVO3BQW7s2pLAQFLw/rfM9jBHBxBU5av/OiPsF2utV7hYa73GxVrrNS7WWq9xsdZ6jYu11mtcrLVe42Kt9RoXa63XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Gj88pPKXKk5UTipOVJ6omFTuqHhC5ZMqTlSeqJhUpooTlaliUvlLFU9crLVe42Kt9RoXa63X+OHDKj5J5Y6KE5U7Kk5UJpWp4g6Vk4pJZaq4Q2WqmFTuqJhUTlROVD6p4pNUPulirfUaF2ut17hYa73GD1+mckfFHSonFXdUTCpTxUnFJ1X8JZU7Kk4qJpWp4g6VT1K5o+KbLtZar3Gx1nqNi7XWa/zwH1MxqZxU3KFyh8pUcYfKScWk8kTFpDJVTCpTxUnFpHJScVLxX3Kx1nqNi7XWa1ystV7jh/9nKiaVqeKOipOKSeWkYlI5UbmjYlKZVP5SxaRyUvFfdrHWeo2LtdZrXKy1XuOHL6v4SypTxTepTBUnFZPKHRV3qJxU3KFyonJSMamcqEwVn1TxJhdrrde4WGu9xsVa6zV++DCVf6liUpkqnqiYVE5UpopPUpkq7lCZKiaVqWJSmSomlTsqJpUTlaniROXNLtZar3Gx1nqNi7XWa/zwUMWbVUwqU8UdKlPFScWkcqJyR8UdKicqf6liUpkqnqj4X3Kx1nqNi7XWa1ystV7DfvGAylQxqXxSxR0qd1ScqNxRMalMFZPKX6qYVO6oOFG5o2JSuaNiUvmkim+6WGu9xsVa6zUu1lqvYb/4IJU7KiaVqeJEZaqYVKaKSeWk4gmVqWJSmSqeUJkq7lB5ouIOlZOKSeWkYlI5qZhUpopJZar4pIu11mtcrLVe42Kt9Rr2iy9SmSruUJkqJpWpYlI5qfgklZOKE5U7KiaVk4pJZap4QuWOihOVT6qYVKaKO1Smiicu1lqvcbHWeo2LtdZr/PCQyh0qU8WkMlVMKp+k8kTFVHGHyidVfJPKScUdKlPFVDGpPKHyZhdrrde4WGu9xsVa6zV+eKjiDpVJZaqYVKaKJypOVD5J5aTiCZWp4o6KSWWqOKmYVKaKSeUOlaliUpkqJpWp4gmVb7pYa73GxVrrNS7WWq/xwz9WcVJxojJVTBWTylRxR8UTFScqU8UTKndUTCpPqJxUnFRMKicqT6jcUfFJF2ut17hYa73GxVrrNewXf0hlqjhROak4UZkqJpWp4g6VqWJSOam4Q+Wk4kTliYo7VE4qJpWp4kRlqrhDZao4UTmpeOJirfUaF2ut17hYa72G/eKLVJ6oOFGZKp5QmSr+kspUMamcVEwqU8UdKicVk8odFScqU8UdKt9U8UkXa63XuFhrvcbFWus17BcfpPK/pOJE5Y6KSeWk4g6VOyomlaliUjmp+CSVqeJE5aRiUjmpOFE5qfiki7XWa1ystV7jYq31GvaLD1KZKk5UpooTlaliUrmj4g6VOypOVE4q/iWVk4pJZaqYVKaKT1K5o+IOlaniky7WWq9xsdZ6jYu11mv88JDKVHGicofKN6lMFU9U3FFxh8onVUwqJxUnFZPKVDGpPFExVZyonKhMFVPFN12stV7jYq31GhdrrdewX3yRylTxhMpUcaLyRMWJylTxTSpTxRMqT1TcoTJVTCpTxRMqd1TcoTJVPHGx1nqNi7XWa1ystV7DfvFBKndUnKjcUTGpTBVPqNxRMan8pYpJ5aTiDpWTihOVqeJE5aTiRGWqOFG5o+KJi7XWa1ystV7jYq31Gj98WcWJylQxVTxRcYfKVDFVnKg8UXGiclJxUjGpTCp3VNyhMlVMKlPFScUnqUwVk8o3Xay1XuNirfUaF2ut17BfPKAyVZyo/KWKO1Smim9S+ZcqnlCZKiaVqWJSmSomlaliUvmmihOVqeKJi7XWa1ystV7jYq31Gj88VDGpTBVTxaQyVdyhMlVMKt+kMlWcqEwVJypTxR0qU8WkMlVMKneoTBUnFZPKExV3qEwVJyrfdLHWeo2LtdZrXKy1XuOHh1ROVJ5QmSruqLhDZVI5qThRmSomlaniDpWp4kRlqphUpopJZao4UfmXVKaKE5U7Kj7pYq31Ghdrrde4WGu9xg8PVUwqU8WkckfFEyonFXdUnKhMFZPKVPFExTepnKhMFVPFHSpTxRMVT1RMKt90sdZ6jYu11mtcrLVe44eHVO6omFQmlb+k8iYqJypPVNxRMamcqNxRcaIyVZyofJLKVDGpTBVPXKy1XuNirfUaF2ut1/jhwyqeqDhRmSomlZOKJ1ROKk4qJpWpYlJ5ouJEZaqYVKaKSeWk4psqJpWpYlKZKiaVqWJS+aaLtdZrXKy1XuNirfUaPzxUcYfKicodKlPFHSp3VEwqk8pJxVTxl1SmikllqphUpooTlaliUpkqJpVJZap4QmWq+Jcu1lqvcbHWeo2LtdZr2C8+SOWTKiaVqeJE5Y6KE5WpYlJ5ouIOlZOKJ1SmihOVk4pJZaqYVKaKT1K5o+KbLtZar3Gx1nqNi7XWa/zwkMpJxaQyVUwqk8pUcaJyUjGp3FFxUnGHyh0qn6RyUjGpnFRMKneoTBWTyknFExUnKicVT1ystV7jYq31Ghdrrdf44cMqJpUnKiaVOyomlSdUpooTlU+qmFROVE4qJpWTijsqJpWpYlI5qfikiknlX7pYa73GxVrrNS7WWq/xwx+rmFSmikllqrhDZaqYVCaVqWKqmFSmipOKSeVE5aTiCZWp4kTliYpJZaqYVKaKJ1ROKiaVqWJS+aSLtdZrXKy1XuNirfUa9osPUpkqTlROKiaVb6o4UZkqJpWp4ptUvqniROWOiidUTiomlaniRGWqmFSmik+6WGu9xsVa6zUu1lqv8cM/VnGiclIxqTyhMlVMFZPKJ6mcVEwVk8pUcaIyVUwqT1TcofJNKk9UTCpTxRMXa63XuFhrvcbFWus1fvgylaliUpkqpopJ5YmKO1ROKu5QmSpOKu6omFSmihOVqWJSOak4UXmiYlKZVKaKT1KZKj7pYq31Ghdrrde4WGu9hv3iAZUnKiaVJyqeUJkqTlROKiaVJyomlZOKSWWqmFSmim9S+aaKSeWJikllqnjiYq31Ghdrrde4WGu9xg8PVdyhMqmcVEwqn6QyVTxRMak8UTGpTBVPqJyoTBWTylTxSRWTylRxonJS8SYXa63XuFhrvcbFWus1fvgwlaliqjhRmVSeUJkqpopvqphUpooTlaniDpWp4kRlqvimikllUrlD5aTikyo+6WKt9RoXa63XuFhrvYb94oNU7qh4QmWqmFTuqJhUTio+SWWqmFSmiknlpGJSmSomlScq3kRlqnhCZap44mKt9RoXa63XuFhrvYb94gGVOyruUPmkijtUpopJZaqYVKaKSeUvVbyJylQxqbxJxaQyVTxxsdZ6jYu11mtcrLVew37xP0xlqphUTiruUJkqJpWpYlKZKiaVk4o7VKaKE5WTiidU7qiYVE4q7lC5o+KbLtZar3Gx1nqNi7XWa/zwkMpfqpgqJpWTikllqjipuEPljopJ5URlqnii4kTlkypOVKaKSeVEZar4JJWp4omLtdZrXKy1XuNirfUaP3xYxSepnKhMFU+oTBWTylTxhMpUcUfFHSonFZPKVDGpTBUnKk+o3FHxTRWfdLHWeo2LtdZrXKy1XuOHL1O5o+IJlU9SmSo+qWJSOVF5ouIJlaliUpkqTlROKk5UJpUnKk5UpopPulhrvcbFWus1LtZar/HDf0zFpPJExaQyVUwVT1RMKlPFicqJyknFVPGEylQxqUwVk8pUcVJxonKiclIxqUwVT1ystV7jYq31Ghdrrdf44T9G5Y6KSeUOlaliUjmpmFROVE4qJpWTikllqrijYlKZVE5UpopJ5UTljopJ5UTlmy7WWq9xsdZ6jYu11mv88GUV31RxonJHxaQyVUwqk8pJxUnFHSqTyknFScWkMlWcqEwVk8pU8UkVk8onVUwqn3Sx1nqNi7XWa1ystV7jhw9T+UsqU8UdKicVd1TcoXJHxUnFicpUMal8U8UnVUwqU8UdFZPKpPJNF2ut17hYa73GxVrrNewXa61XuFhrvcbFWus1LtZar3Gx1nqNi7XWa1ystV7jYq31Ghdrrde4WGu9xsVa6zUu1lqvcbHWeo2LtdZrXKy1XuNirfUa/wcXDanw1SpjIgAAAABJRU5ErkJggg=="
}
```

</details>

<details><summary><code>POST /api/v1/auth/two-factor/enable</code></summary>

Request: `POST /api/v1/auth/two-factor/enable`

```json
{
  "code": "771327"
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
  "code": "084439"
}
```

Response `200`:

```json
{
  "twoFactor": "off"
}
```

</details>

## Super admin

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/dashboard` | Super admin dashboard | Platform super admin |
| `GET` | `/api/v1/super-admin/modules` | List modules | Platform super admin |
| `GET` | `/api/v1/super-admin/organizations` | List organizations | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations` | Create an organization with its first admin and branches | Platform super admin |
| `GET` | `/api/v1/super-admin/organizations/{id}` | Get an organization | Platform super admin |
| `PATCH` | `/api/v1/super-admin/organizations/{id}` | Edit an organization | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/suspend` | Suspend an organization | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/activate` | Activate an organization | Platform super admin |
| `PUT` | `/api/v1/super-admin/organizations/{id}/modules/{moduleKey}` | Switch a module on or off for an organization | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/admins/{userId}/reset-password` | Reset an organization admin's password | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/branches` | Add a branch to an organization | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/branches/{branchId}/deactivate` | Deactivate a branch | Platform super admin |
| `POST` | `/api/v1/super-admin/organizations/{id}/branches/{branchId}/activate` | Activate a branch | Platform super admin |
| `DELETE` | `/api/v1/super-admin/organizations/{id}/branches/{branchId}` | Delete an unused branch | Platform super admin |
| `GET` | `/api/v1/super-admin/attendance/overview` | Attendance across every organization | Platform super admin |
| `GET` | `/api/v1/super-admin/audit-logs` | The platform audit log | Platform super admin |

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

<details><summary><code>GET /api/v1/super-admin/organizations</code></summary>

Request: `GET /api/v1/super-admin/organizations`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
      "createdAt": "2026-12-04T09:50:10.542Z",
      "updatedAt": "2026-12-04T09:50:10.542Z",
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
  "id": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
  "createdAt": "2026-12-04T09:50:10.542Z",
  "updatedAt": "2026-12-04T09:50:10.542Z",
  "admin": {
    "id": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
    "name": "Lakshmi Prasad",
    "email": "admin@srividya.example"
  }
}
```

</details>

<details><summary><code>GET /api/v1/super-admin/organizations/{id}</code></summary>

Request: `GET /api/v1/super-admin/organizations/01a24076-166d-7691-8059-f9c147c3ed2b`

Response `200`:

```json
{
  "id": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
  "createdAt": "2026-12-04T09:50:10.542Z",
  "updatedAt": "2026-12-04T09:50:10.770Z",
  "_count": {
    "users": 1,
    "branches": 2,
    "roles": 9,
    "classes": 3
  },
  "admins": [
    {
      "id": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "name": "Lakshmi Prasad",
      "email": "admin@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null
    }
  ],
  "branches": [
    {
      "id": "01a24076-16fd-76e3-8a53-b326ea7002e1",
      "name": "Ameerpet Campus",
      "code": "AMP",
      "status": "ACTIVE"
    },
    {
      "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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

<details><summary><code>PATCH /api/v1/super-admin/organizations/{id}</code></summary>

Request: `PATCH /api/v1/super-admin/organizations/01a24076-166d-7691-8059-f9c147c3ed2b`

```json
{
  "contactPhone": "9848012399"
}
```

Response `200`:

```json
{
  "id": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
  "createdAt": "2026-12-04T09:50:10.542Z",
  "updatedAt": "2026-12-04T09:50:10.770Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/suspend</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a24076-17bd-7451-9740-e81dafee8ff8/suspend`

Response `200`:

```json
{
  "id": "01a24076-17bd-7451-9740-e81dafee8ff8",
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
  "createdAt": "2026-12-04T09:50:10.877Z",
  "updatedAt": "2026-12-04T09:50:11.575Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/activate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a24076-17bd-7451-9740-e81dafee8ff8/activate`

Response `200`:

```json
{
  "id": "01a24076-17bd-7451-9740-e81dafee8ff8",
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
  "createdAt": "2026-12-04T09:50:10.877Z",
  "updatedAt": "2026-12-04T09:50:11.583Z"
}
```

</details>

<details><summary><code>PUT /api/v1/super-admin/organizations/{id}/modules/{moduleKey}</code></summary>

Request: `PUT /api/v1/super-admin/organizations/01a24076-166d-7691-8059-f9c147c3ed2b/modules/academic`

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

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/admins/{userId}/reset-password</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a24076-17bd-7451-9740-e81dafee8ff8/admins/01a24076-1828-7960-a3a5-3e70319fc847/reset-password`

Response `200`:

```json
{
  "user": {
    "id": "01a24076-1828-7960-a3a5-3e70319fc847",
    "name": "Mary Joseph",
    "email": "admin@littleflower.example"
  },
  "temporaryPassword": "Aw4z-hryA-qEAr"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a24076-166d-7691-8059-f9c147c3ed2b/branches`

```json
{
  "name": "Dilsukhnagar Campus",
  "code": "DSNR"
}
```

Response `201`:

```json
{
  "id": "01a24076-1765-7ad3-9101-fef49088117f",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "ACTIVE",
  "createdAt": "2026-12-04T09:50:10.789Z",
  "updatedAt": "2026-12-04T09:50:10.789Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches/{branchId}/deactivate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a24076-166d-7691-8059-f9c147c3ed2b/branches/01a24076-1765-7ad3-9101-fef49088117f/deactivate`

Response `200`:

```json
{
  "id": "01a24076-1765-7ad3-9101-fef49088117f",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "INACTIVE",
  "createdAt": "2026-12-04T09:50:10.789Z",
  "updatedAt": "2026-12-04T09:50:10.816Z"
}
```

</details>

<details><summary><code>POST /api/v1/super-admin/organizations/{id}/branches/{branchId}/activate</code></summary>

Request: `POST /api/v1/super-admin/organizations/01a24076-166d-7691-8059-f9c147c3ed2b/branches/01a24076-1765-7ad3-9101-fef49088117f/activate`

Response `200`:

```json
{
  "id": "01a24076-1765-7ad3-9101-fef49088117f",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Dilsukhnagar Campus",
  "code": "DSNR",
  "status": "ACTIVE",
  "createdAt": "2026-12-04T09:50:10.789Z",
  "updatedAt": "2026-12-04T09:50:10.827Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/super-admin/organizations/{id}/branches/{branchId}</code></summary>

Request: `DELETE /api/v1/super-admin/organizations/01a24076-166d-7691-8059-f9c147c3ed2b/branches/01a24076-1765-7ad3-9101-fef49088117f`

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
      "id": "01a24076-17bd-7451-9740-e81dafee8ff8",
      "name": "Little Flower High School",
      "type": "SCHOOL",
      "status": "ACTIVE",
      "enabled": false,
      "branches": 1
    },
    {
      "id": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "name": "Sri Vidya Junior College",
      "type": "INTERMEDIATE",
      "status": "ACTIVE",
      "enabled": true,
      "branches": 2,
      "today": "2026-12-04",
      "studentsMarked": 2,
      "sectionsMarked": 1,
      "percentage": 100,
      "staffPresent": 1,
      "devices": 2,
      "devicesOnline": 2,
      "lastPunchAt": "2026-12-04T09:51:19.271Z",
      "alertsLast30Days": 0,
      "pendingLeave": 0
    },
    {
      "id": "01a24076-1849-7471-8ddb-3b39bdacaf74",
      "name": "Vignan Degree College",
      "type": "DEGREE",
      "status": "ACTIVE",
      "enabled": false,
      "branches": 1
    }
  ],
  "totals": {
    "organizations": 3,
    "withAttendance": 1,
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
      "id": "01a24077-a696-7780-85fa-dcbcc0a56890",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a24075-fbda-7ca0-8e0f-bb6e649fdb51",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "login",
      "entity": "super_admin",
      "entityId": "01a24075-fbda-7ca0-8e0f-bb6e649fdb51",
      "details": {
        "ip": "127.0.0.1"
      },
      "createdAt": "2026-12-04T09:51:52.981Z",
      "organizationName": null
    },
    {
      "id": "01a24077-2cbe-7582-a9e6-c17417c4109b",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a24075-fbda-7ca0-8e0f-bb6e649fdb51",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "two-step login on",
      "entity": "super_admin",
      "entityId": "01a24075-fbda-7ca0-8e0f-bb6e649fdb51",
      "details": null,
      "createdAt": "2026-12-04T09:51:21.790Z",
      "organizationName": null
    },
    {
      "id": "01a24077-2c8a-7441-9f23-80c1785afb44",
      "organizationId": null,
      "actorType": "super_admin",
      "actorId": "01a24075-fbda-7ca0-8e0f-bb6e649fdb51",
      "actorName": "Super Admin",
      "branchId": null,
      "action": "two-step login setup",
      "entity": "super_admin",
      "entityId": "01a24075-fbda-7ca0-8e0f-bb6e649fdb51",
      "details": null,
      "createdAt": "2026-12-04T09:51:21.737Z",
      "organizationName": null
    }
  ],
  "total": 223,
  "page": 1,
  "pageSize": 3
}
```

</details>

## Super admin: predefined roles

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/permissions` | Every permission on the platform | Platform super admin |
| `GET` | `/api/v1/super-admin/predefined-roles` | List predefined roles | Platform super admin |
| `POST` | `/api/v1/super-admin/predefined-roles` | Create a predefined role | Platform super admin |
| `PUT` | `/api/v1/super-admin/predefined-roles/{key}` | Change a predefined role's permissions | Platform super admin |
| `DELETE` | `/api/v1/super-admin/predefined-roles/{key}` | Delete a predefined role you created | Platform super admin |
| `POST` | `/api/v1/super-admin/predefined-roles/{key}/reset` | Reset a predefined role to its defaults | Platform super admin |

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
    "updatedAt": "2026-12-04T09:50:05.277Z",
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
    "updatedAt": "2026-12-04T09:50:05.280Z",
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
    "updatedAt": "2026-12-04T09:50:05.282Z",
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
  "updatedAt": "2026-12-04T09:50:10.482Z",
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
  "updatedAt": "2026-12-04T09:50:10.498Z",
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
  "updatedAt": "2026-12-04T09:50:10.517Z",
  "customizedIn": 0
}
```

</details>

## Organization

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/dashboard` | Dashboard of the organization | Any staff user of the organization |
| `GET` | `/api/v1/organization` | Your organization's details | Permission `platform.organization.view` |
| `PATCH` | `/api/v1/organization` | Change your organization's contact details | Permission `platform.organization.update` |
| `GET` | `/api/v1/organization/settings` | Settings every screen needs (any staff user) | Any staff user of the organization |
| `GET` | `/api/v1/branches` | List branches | Permission `platform.branch.view` |
| `GET` | `/api/v1/branches/{id}` | Get a branch | Permission `platform.branch.view` |
| `PATCH` | `/api/v1/branches/{id}` | Rename a branch | Permission `platform.branch.update` |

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

<details><summary><code>GET /api/v1/organization</code></summary>

Request: `GET /api/v1/organization`

Response `200`:

```json
{
  "id": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
  "createdAt": "2026-12-04T09:50:10.542Z",
  "updatedAt": "2026-12-04T09:50:10.770Z",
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
  "id": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
  "createdAt": "2026-12-04T09:50:10.542Z",
  "updatedAt": "2026-12-04T09:50:12.503Z"
}
```

</details>

<details><summary><code>GET /api/v1/organization/settings</code></summary>

Request: `GET /api/v1/organization/settings`

Response `200`:

```json
{
  "id": "01a24076-166d-7691-8059-f9c147c3ed2b",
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

<details><summary><code>GET /api/v1/branches</code></summary>

Request: `GET /api/v1/branches`

Response `200`:

```json
[
  {
    "id": "01a24076-16fd-76e3-8a53-b326ea7002e1",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Ameerpet Campus",
    "code": "AMP",
    "status": "ACTIVE",
    "createdAt": "2026-12-04T09:50:10.685Z",
    "updatedAt": "2026-12-04T09:50:10.685Z",
    "students": 0
  },
  {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "KPHB Campus",
    "code": "KPHB",
    "status": "ACTIVE",
    "createdAt": "2026-12-04T09:50:10.681Z",
    "updatedAt": "2026-12-04T09:50:10.681Z",
    "students": 0
  }
]
```

</details>

<details><summary><code>GET /api/v1/branches/{id}</code></summary>

Request: `GET /api/v1/branches/01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
{
  "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "KPHB Campus",
  "code": "KPHB",
  "status": "ACTIVE",
  "createdAt": "2026-12-04T09:50:10.681Z",
  "updatedAt": "2026-12-04T09:50:10.681Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/branches/{id}</code></summary>

Request: `PATCH /api/v1/branches/01a24076-16fd-76e3-8a53-b326ea7002e1`

```json
{
  "name": "Ameerpet Campus"
}
```

Response `200`:

```json
{
  "id": "01a24076-16fd-76e3-8a53-b326ea7002e1",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Ameerpet Campus",
  "code": "AMP",
  "status": "ACTIVE",
  "createdAt": "2026-12-04T09:50:10.685Z",
  "updatedAt": "2026-12-04T09:50:12.603Z"
}
```

</details>

## Organization: users

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/users` | List users | Permission `access.user.view` |
| `POST` | `/api/v1/users` | Create a user | Permission `access.user.create` |
| `GET` | `/api/v1/users/{id}` | Get a user | Permission `access.user.view` |
| `PATCH` | `/api/v1/users/{id}` | Rename a user | Permission `access.user.update` |
| `POST` | `/api/v1/users/{id}/deactivate` | Deactivate a user | Permission `access.user.update` |
| `POST` | `/api/v1/users/{id}/activate` | Activate a user | Permission `access.user.update` |
| `POST` | `/api/v1/users/{id}/reset-password` | Reset a user's password (temporary password shown once) | Permission `access.user.update` |
| `POST` | `/api/v1/users/{id}/roles` | Give a user a role (at a branch) | Permission `access.user.update` |
| `DELETE` | `/api/v1/users/{id}/roles/{assignmentId}` | Take a role away from a user | Permission `access.user.update` |

<details><summary><code>GET /api/v1/users</code></summary>

Request: `GET /api/v1/users`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a24076-21e6-76c2-a06d-434b3531f10c",
      "name": "Jaya Sri",
      "email": "jaya@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null,
      "createdAt": "2026-12-04T09:50:13.478Z",
      "roles": [
        {
          "id": "01a24076-21e6-76c2-a06d-4365cab7e166",
          "role": {
            "id": "01a24076-1688-7ad3-8471-c24abe1e7438",
            "name": "Junior faculty"
          },
          "branch": {
            "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
            "name": "KPHB Campus"
          }
        }
      ]
    },
    {
      "id": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "name": "Lakshmi Prasad",
      "email": "admin@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": "2026-12-04T09:50:12.451Z",
      "createdAt": "2026-12-04T09:50:10.655Z",
      "roles": [
        {
          "id": "01a24076-16de-71d1-ad1c-e74cd65fa678",
          "role": {
            "id": "01a24076-167a-73d0-9a78-cf8d605524af",
            "name": "Organization admin"
          },
          "branch": null
        }
      ]
    },
    {
      "id": "01a24076-22a7-7591-b11f-5b1916029888",
      "name": "Naveen DTP",
      "email": "naveen@srividya.example",
      "status": "ACTIVE",
      "lastLoginAt": null,
      "createdAt": "2026-12-04T09:50:13.672Z",
      "roles": [
        {
          "id": "01a24076-22a8-7a90-80ef-ff0f29694d44",
          "role": {
            "id": "01a24076-168b-7201-a955-d543ec63237f",
            "name": "DTP operator"
          },
          "branch": {
            "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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

<details><summary><code>POST /api/v1/users</code></summary>

Request: `POST /api/v1/users`

```json
{
  "name": "Ravi Kumar",
  "email": "ravi@srividya.example",
  "password": "Welcome@123",
  "roles": [
    {
      "roleId": "01a24076-1683-7e71-9c19-7c43cbe4b398",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f"
    }
  ]
}
```

Response `201`:

```json
{
  "id": "01a24076-2183-75f2-8d09-eac6592962af",
  "name": "Ravi Kumar",
  "email": "ravi@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-04T09:50:13.380Z",
  "roles": [
    {
      "id": "01a24076-2183-75f2-8d09-eae6dfafc5d6",
      "role": {
        "id": "01a24076-1683-7e71-9c19-7c43cbe4b398",
        "name": "Branch admin"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/users/{id}</code></summary>

Request: `GET /api/v1/users/01a24076-21e6-76c2-a06d-434b3531f10c`

Response `200`:

```json
{
  "id": "01a24076-21e6-76c2-a06d-434b3531f10c",
  "name": "Jaya Sri",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-04T09:50:13.478Z",
  "roles": [
    {
      "id": "01a24076-21e6-76c2-a06d-4365cab7e166",
      "role": {
        "id": "01a24076-1688-7ad3-8471-c24abe1e7438",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>PATCH /api/v1/users/{id}</code></summary>

Request: `PATCH /api/v1/users/01a24076-21e6-76c2-a06d-434b3531f10c`

```json
{
  "name": "Jaya Sri K."
}
```

Response `200`:

```json
{
  "id": "01a24076-21e6-76c2-a06d-434b3531f10c",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-04T09:50:13.478Z",
  "roles": [
    {
      "id": "01a24076-21e6-76c2-a06d-4365cab7e166",
      "role": {
        "id": "01a24076-1688-7ad3-8471-c24abe1e7438",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/deactivate</code></summary>

Request: `POST /api/v1/users/01a24076-2322-7f82-9f27-e3fc191435b3/deactivate`

Response `200`:

```json
{
  "id": "01a24076-2322-7f82-9f27-e3fc191435b3",
  "name": "Temp Clerk",
  "email": "temp@srividya.example",
  "status": "INACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-04T09:50:13.794Z",
  "roles": [
    {
      "id": "01a24076-2322-7f82-9f27-e41a75e26edc",
      "role": {
        "id": "01a24076-168b-7201-a955-d543ec63237f",
        "name": "DTP operator"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/activate</code></summary>

Request: `POST /api/v1/users/01a24076-2322-7f82-9f27-e3fc191435b3/activate`

Response `200`:

```json
{
  "id": "01a24076-2322-7f82-9f27-e3fc191435b3",
  "name": "Temp Clerk",
  "email": "temp@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-04T09:50:13.794Z",
  "roles": [
    {
      "id": "01a24076-2322-7f82-9f27-e41a75e26edc",
      "role": {
        "id": "01a24076-168b-7201-a955-d543ec63237f",
        "name": "DTP operator"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/reset-password</code></summary>

Request: `POST /api/v1/users/01a24076-2322-7f82-9f27-e3fc191435b3/reset-password`

Response `200`:

```json
{
  "user": {
    "id": "01a24076-2322-7f82-9f27-e3fc191435b3",
    "name": "Temp Clerk",
    "email": "temp@srividya.example"
  },
  "temporaryPassword": "TCqw-gmPW-n34h"
}
```

</details>

<details><summary><code>POST /api/v1/users/{id}/roles</code></summary>

Request: `POST /api/v1/users/01a24076-21e6-76c2-a06d-434b3531f10c/roles`

```json
{
  "roleId": "01a24076-1686-70f1-b827-2a1ffd17b82a",
  "branchId": "01a24076-16fd-76e3-8a53-b326ea7002e1"
}
```

Response `201`:

```json
{
  "id": "01a24076-21e6-76c2-a06d-434b3531f10c",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-04T09:50:13.478Z",
  "roles": [
    {
      "id": "01a24076-21e6-76c2-a06d-4365cab7e166",
      "role": {
        "id": "01a24076-1688-7ad3-8471-c24abe1e7438",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      }
    },
    {
      "id": "01a24076-2368-76e3-a7af-87e67fc577d8",
      "role": {
        "id": "01a24076-1686-70f1-b827-2a1ffd17b82a",
        "name": "Senior faculty"
      },
      "branch": {
        "id": "01a24076-16fd-76e3-8a53-b326ea7002e1",
        "name": "Ameerpet Campus"
      }
    }
  ]
}
```

</details>

<details><summary><code>DELETE /api/v1/users/{id}/roles/{assignmentId}</code></summary>

Request: `DELETE /api/v1/users/01a24076-21e6-76c2-a06d-434b3531f10c/roles/01a24076-2368-76e3-a7af-87e67fc577d8`

Response `200`:

```json
{
  "id": "01a24076-21e6-76c2-a06d-434b3531f10c",
  "name": "Jaya Sri K.",
  "email": "jaya@srividya.example",
  "status": "ACTIVE",
  "lastLoginAt": null,
  "createdAt": "2026-12-04T09:50:13.478Z",
  "roles": [
    {
      "id": "01a24076-21e6-76c2-a06d-4365cab7e166",
      "role": {
        "id": "01a24076-1688-7ad3-8471-c24abe1e7438",
        "name": "Junior faculty"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      }
    }
  ]
}
```

</details>

## Organization: roles

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/permissions` | Permissions the organization can use | Permission `access.role.view` |
| `GET` | `/api/v1/roles` | List roles | Permission `access.role.view` |
| `POST` | `/api/v1/roles` | Create a role | Permission `access.role.create` |
| `GET` | `/api/v1/roles/{id}` | Get a role | Permission `access.role.view` |
| `PATCH` | `/api/v1/roles/{id}` | Edit a role | Permission `access.role.update` |
| `DELETE` | `/api/v1/roles/{id}` | Delete a role | Permission `access.role.delete` |
| `POST` | `/api/v1/roles/{id}/reset` | Reset a customized predefined role | Permission `access.role.update` |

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

<details><summary><code>GET /api/v1/roles</code></summary>

Request: `GET /api/v1/roles`

Response `200`:

```json
[
  {
    "id": "01a24076-167a-73d0-9a78-cf8d605524af",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
    "createdAt": "2026-12-04T09:50:10.554Z",
    "updatedAt": "2026-12-04T09:50:10.554Z",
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
    "id": "01a24076-167d-7c83-87a8-f25a82826be9",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
    "createdAt": "2026-12-04T09:50:10.558Z",
    "updatedAt": "2026-12-04T09:50:10.558Z",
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
    "id": "01a24076-1680-79a3-bcad-6412fdc74384",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
    "createdAt": "2026-12-04T09:50:10.561Z",
    "updatedAt": "2026-12-04T09:50:10.561Z",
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
  "id": "01a24076-2104-7020-88fa-defc10dc1b02",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Hostel warden",
  "description": "Sees students and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-04T09:50:13.252Z",
  "updatedAt": "2026-12-04T09:50:13.252Z"
}
```

</details>

<details><summary><code>GET /api/v1/roles/{id}</code></summary>

Request: `GET /api/v1/roles/01a24076-2104-7020-88fa-defc10dc1b02`

Response `200`:

```json
{
  "id": "01a24076-2104-7020-88fa-defc10dc1b02",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Hostel warden",
  "description": "Sees students and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-04T09:50:13.252Z",
  "updatedAt": "2026-12-04T09:50:13.252Z",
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

Request: `PATCH /api/v1/roles/01a24076-2104-7020-88fa-defc10dc1b02`

```json
{
  "description": "Sees students of the hostel and marks attendance"
}
```

Response `200`:

```json
{
  "id": "01a24076-2104-7020-88fa-defc10dc1b02",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Hostel warden",
  "description": "Sees students of the hostel and marks attendance",
  "permissions": [
    "students.student.view",
    "attendance.record.view",
    "attendance.record.mark"
  ],
  "templateKey": null,
  "customized": false,
  "createdAt": "2026-12-04T09:50:13.252Z",
  "updatedAt": "2026-12-04T09:50:13.268Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/roles/{id}</code></summary>

Request: `DELETE /api/v1/roles/01a24076-2104-7020-88fa-defc10dc1b02`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/roles/{id}/reset</code></summary>

Request: `POST /api/v1/roles/01a24076-1688-7ad3-8471-c24abe1e7438/reset`

Response `200`:

```json
{
  "id": "01a24076-1688-7ad3-8471-c24abe1e7438",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
  "createdAt": "2026-12-04T09:50:10.569Z",
  "updatedAt": "2026-12-04T09:50:13.276Z",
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

## Organization: audit log

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/audit-logs` | The organization's audit log | Permission `audit.log.view` |

<details><summary><code>GET /api/v1/audit-logs</code></summary>

Request: `GET /api/v1/audit-logs?page=1&pageSize=3`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a24077-2c7f-73e1-a4cf-b11acc30fdd2",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "actorType": "user",
      "actorId": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "action": "enrol",
      "entity": "student",
      "entityId": "01a24077-2c56-7062-a3ca-a6578652925d",
      "details": {
        "year": "2026-27",
        "rollNo": "40",
        "section": "A"
      },
      "createdAt": "2026-12-04T09:51:21.727Z"
    },
    {
      "id": "01a24077-2c59-78c0-8ddb-06404596ea37",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "actorType": "user",
      "actorId": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "action": "admit",
      "entity": "student",
      "entityId": "01a24077-2c56-7062-a3ca-a6578652925d",
      "details": {
        "fullName": "Kiran Teja",
        "admissionNo": "SVJC/26/0009"
      },
      "createdAt": "2026-12-04T09:51:21.689Z"
    },
    {
      "id": "01a24077-2c3b-72f0-9224-6683397fda6c",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "actorType": "user",
      "actorId": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "actorName": "Lakshmi Prasad",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "action": "undo promotion",
      "entity": "students",
      "entityId": "01a24077-2c18-79f3-8a39-d6ecd8beae24",
      "details": {
        "students": 2
      },
      "createdAt": "2026-12-04T09:51:21.659Z"
    }
  ],
  "total": 190,
  "page": 1,
  "pageSize": 3
}
```

</details>

## Academic

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/academic-years` | List academic years | Permission `academic.year.view` |
| `POST` | `/api/v1/academic-years` | Create an academic year | Permission `academic.year.create` |
| `PATCH` | `/api/v1/academic-years/{id}` | Rename or change the dates of a year | Permission `academic.year.update` |
| `DELETE` | `/api/v1/academic-years/{id}` | Delete an unused year | Permission `academic.year.delete` |
| `POST` | `/api/v1/academic-years/{id}/activate` | Make a year the current one | Permission `academic.year.update` |
| `GET` | `/api/v1/academic-structure` | The organization's structure (levels and classes) | Permission `academic.structure.view` |
| `PUT` | `/api/v1/academic-structure/level-names` | Rename the levels (e.g. Year, Group, Stream) | Permission `academic.structure.update` |
| `PUT` | `/api/v1/academic-structure/school-classes` | School: choose the classes taught | Permission `academic.structure.update` |
| `PUT` | `/api/v1/academic-structure/groups` | Intermediate: choose the groups (MPC, BiPC …) | Permission `academic.structure.update` |
| `POST` | `/api/v1/academic-structure/streams` | Intermediate: add a stream to a group | Permission `academic.structure.create` |
| `PATCH` | `/api/v1/academic-structure/streams/{group}/{code}` | Intermediate: rename a stream | Permission `academic.structure.update` |
| `DELETE` | `/api/v1/academic-structure/streams/{group}/{code}` | Intermediate: delete a stream | Permission `academic.structure.delete` |
| `POST` | `/api/v1/academic-structure/courses` | Degree / Engineering: add a course | Permission `academic.structure.create` |
| `POST` | `/api/v1/academic-structure/courses/{id}/specializations` | Degree / Engineering: add a specialization | Permission `academic.structure.create` |
| `PATCH` | `/api/v1/academic-structure/programmes/{id}` | Edit a course or specialization | Permission `academic.structure.update` |
| `DELETE` | `/api/v1/academic-structure/programmes/{id}` | Delete a course or specialization | Permission `academic.structure.delete` |
| `PATCH` | `/api/v1/classes/{id}` | Edit a class or section | Permission `academic.structure.update` |
| `DELETE` | `/api/v1/classes/{id}` | Delete a class or section | Permission `academic.structure.delete` |
| `GET` | `/api/v1/branches/{id}/sections` | List a branch's sections | Permission `academic.structure.view` |
| `POST` | `/api/v1/branches/{id}/sections` | Add a section at a branch | Permission `academic.structure.create` |
| `PUT` | `/api/v1/branches/{id}/groups` | Intermediate: the groups a branch runs | Permission `academic.structure.update` |
| `GET` | `/api/v1/subjects` | List subjects | Permission `academic.subject.view` |
| `POST` | `/api/v1/subjects` | Create a subject | Permission `academic.subject.create` |
| `PATCH` | `/api/v1/subjects/{id}` | Edit a subject | Permission `academic.subject.update` |
| `DELETE` | `/api/v1/subjects/{id}` | Delete a subject | Permission `academic.subject.delete` |
| `GET` | `/api/v1/subjects/{id}/chapters` | List a subject's chapters (syllabus) | Permission `academic.subject.view` |
| `POST` | `/api/v1/subjects/{id}/chapters` | Add chapters to a subject | Permission `academic.subject.update` |
| `PUT` | `/api/v1/subjects/{id}/chapters/order` | Reorder a subject's chapters | Permission `academic.subject.update` |
| `PATCH` | `/api/v1/chapters/{id}` | Edit a chapter | Permission `academic.subject.update` |
| `DELETE` | `/api/v1/chapters/{id}` | Delete a chapter | Permission `academic.subject.update` |
| `GET` | `/api/v1/classes/{id}/subjects` | Subjects taught in a class or section | Permission `academic.structure.view` |
| `PUT` | `/api/v1/classes/{id}/subjects` | Set the subjects of a class or section | Permission `academic.structure.update` |
| `GET` | `/api/v1/calendar` | Calendar: weekly off days and holidays | Permission `academic.calendar.view` |
| `PUT` | `/api/v1/calendar/weekly-off` | Set the weekly off days | Permission `academic.calendar.update` |
| `POST` | `/api/v1/holidays` | Add a holiday | Permission `academic.calendar.create` |
| `DELETE` | `/api/v1/holidays/{id}` | Delete a holiday | Permission `academic.calendar.delete` |

<details><summary><code>GET /api/v1/academic-years</code></summary>

Request: `GET /api/v1/academic-years`

Response `200`:

```json
[
  {
    "id": "01a24076-1e99-7382-bf88-339f490a7ced",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "2027-28 (planned)",
    "startsOn": "2027-06-01T00:00:00.000Z",
    "endsOn": "2028-03-31T00:00:00.000Z",
    "status": "PLANNED",
    "createdAt": "2026-12-04T09:50:12.634Z",
    "updatedAt": "2026-12-04T09:50:12.645Z"
  },
  {
    "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "2026-27",
    "startsOn": "2026-06-01T00:00:00.000Z",
    "endsOn": "2027-03-31T00:00:00.000Z",
    "status": "ACTIVE",
    "createdAt": "2026-12-04T09:50:12.615Z",
    "updatedAt": "2026-12-04T09:50:12.625Z"
  }
]
```

</details>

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
  "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "2026-27",
  "startsOn": "2026-06-01T00:00:00.000Z",
  "endsOn": "2027-03-31T00:00:00.000Z",
  "status": "PLANNED",
  "createdAt": "2026-12-04T09:50:12.615Z",
  "updatedAt": "2026-12-04T09:50:12.615Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/academic-years/{id}</code></summary>

Request: `PATCH /api/v1/academic-years/01a24076-1e99-7382-bf88-339f490a7ced`

```json
{
  "name": "2027-28 (planned)"
}
```

Response `200`:

```json
{
  "id": "01a24076-1e99-7382-bf88-339f490a7ced",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "2027-28 (planned)",
  "startsOn": "2027-06-01T00:00:00.000Z",
  "endsOn": "2028-03-31T00:00:00.000Z",
  "status": "PLANNED",
  "createdAt": "2026-12-04T09:50:12.634Z",
  "updatedAt": "2026-12-04T09:50:12.645Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/academic-years/{id}</code></summary>

Request: `DELETE /api/v1/academic-years/01a24076-1eb7-70e2-97cd-5fcb5064759a`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/academic-years/{id}/activate</code></summary>

Request: `POST /api/v1/academic-years/01a24076-1e86-7430-8166-a1a10e93fd15/activate`

Response `200`:

```json
{
  "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "2026-27",
  "startsOn": "2026-06-01T00:00:00.000Z",
  "endsOn": "2027-03-31T00:00:00.000Z",
  "status": "ACTIVE",
  "createdAt": "2026-12-04T09:50:12.615Z",
  "updatedAt": "2026-12-04T09:50:12.625Z"
}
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
      "id": "01a24076-16f3-7160-9877-3422314de4e5",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
      "nextClassId": "01a24076-16f5-7600-a08a-29fa5fb90187",
      "createdAt": "2026-12-04T09:50:10.675Z",
      "updatedAt": "2026-12-04T09:50:10.679Z"
    },
    {
      "id": "01a24076-16f5-7600-a08a-29fa5fb90187",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
      "createdAt": "2026-12-04T09:50:10.677Z",
      "updatedAt": "2026-12-04T09:50:10.677Z"
    },
    {
      "id": "01a24076-16f5-7600-a08a-2a0b10a26f0b",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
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
      "createdAt": "2026-12-04T09:50:10.678Z",
      "updatedAt": "2026-12-04T09:50:10.678Z"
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
    "01a24076-16f9-72f1-bee0-94ad6cd2ed3f": [
      "MPC",
      "BIPC",
      "CEC"
    ],
    "01a24076-16fd-76e3-8a53-b326ea7002e1": [
      "MPC",
      "BIPC"
    ]
  },
  "sectionCounts": {
    "01a24076-16f3-7160-9877-3422314de4e5": 4,
    "01a24076-16f5-7600-a08a-29fa5fb90187": 1,
    "01a24076-16f5-7600-a08a-2a0b10a26f0b": 0,
    "01a24076-1ef1-78d0-baed-4c909010b692": 3,
    "01a24076-1ef6-72d1-b154-1d637cd068fd": 1,
    "01a24076-1efa-7e50-99a8-a219a27f1cda": 1,
    "01a24076-1efe-7d90-bcd0-b45af2d0f36f": 0,
    "01a24076-1f01-7a73-b1aa-eca44ad19609": 0,
    "01a24076-1f04-7c22-9c42-b905d1ac5b85": 0,
    "01a24076-1ef4-7730-b2d7-da87d9d7bd18": 2,
    "01a24076-1ef8-7571-ba3e-a592575a52ff": 1,
    "01a24076-1efc-7432-996e-dc389cdd28eb": 1,
    "01a24076-1eff-7093-aefb-9e319bdaf2ea": 0,
    "01a24076-1f02-7222-8d2e-c57e1b15938b": 0,
    "01a24076-1f05-76a3-b602-34f9eee90a37": 0,
    "01a24076-1f19-7ed2-9d73-7a1c0398e57f": 1,
    "01a24076-1f1c-7601-97c8-869ff83a5400": 0
  }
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
    "id": "01a24076-1f19-7ed2-9d73-7a1c0398e57f",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": null,
    "parentId": "01a24076-1ef1-78d0-baed-4c909010b692",
    "level": 3,
    "name": "IIT-JEE Coaching",
    "code": "IIT",
    "sortOrder": 1,
    "isActive": true,
    "builtIn": false,
    "longTerm": false,
    "placeholder": false,
    "nextClassId": null,
    "createdAt": "2026-12-04T09:50:12.762Z",
    "updatedAt": "2026-12-04T09:50:12.762Z"
  },
  {
    "id": "01a24076-1f1c-7601-97c8-869ff83a5400",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": null,
    "parentId": "01a24076-1ef6-72d1-b154-1d637cd068fd",
    "level": 3,
    "name": "IIT-JEE Coaching",
    "code": "IIT",
    "sortOrder": 1,
    "isActive": true,
    "builtIn": false,
    "longTerm": false,
    "placeholder": false,
    "nextClassId": null,
    "createdAt": "2026-12-04T09:50:12.764Z",
    "updatedAt": "2026-12-04T09:50:12.764Z"
  }
]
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
  "id": "01a24076-1c17-7010-9f67-4b4ff10ce94c",
  "organizationId": "01a24076-1849-7471-8ddb-3b39bdacaf74",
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
  "createdAt": "2026-12-04T09:50:11.992Z",
  "updatedAt": "2026-12-04T09:50:11.992Z"
}
```

</details>

<details><summary><code>POST /api/v1/academic-structure/courses/{id}/specializations</code></summary>

Request: `POST /api/v1/academic-structure/courses/01a24076-1c31-7e82-92d1-0da70ec828be/specializations`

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
  "id": "01a24076-1c40-7141-9280-9e2f4225660e",
  "organizationId": "01a24076-1849-7471-8ddb-3b39bdacaf74",
  "branchId": null,
  "parentId": "01a24076-1c31-7e82-92d1-0da70ec828be",
  "level": 2,
  "name": "Maths, Physics, Computers",
  "code": "MPCS",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-04T09:50:12.033Z",
  "updatedAt": "2026-12-04T09:50:12.033Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/academic-structure/programmes/{id}</code></summary>

Request: `PATCH /api/v1/academic-structure/programmes/01a24076-1c40-7141-9280-9e2f4225660e`

```json
{
  "name": "Maths, Physics, Computer Science"
}
```

Response `200`:

```json
{
  "id": "01a24076-1c40-7141-9280-9e2f4225660e",
  "organizationId": "01a24076-1849-7471-8ddb-3b39bdacaf74",
  "branchId": null,
  "parentId": "01a24076-1c31-7e82-92d1-0da70ec828be",
  "level": 2,
  "name": "Maths, Physics, Computer Science",
  "code": "MPCS",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-04T09:50:12.033Z",
  "updatedAt": "2026-12-04T09:50:12.055Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/academic-structure/programmes/{id}</code></summary>

Request: `DELETE /api/v1/academic-structure/programmes/01a24076-1c17-7010-9f67-4b4ff10ce94c`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>PATCH /api/v1/classes/{id}</code></summary>

Request: `PATCH /api/v1/classes/01a24076-1f93-7081-8678-730b5cb8dd78`

```json
{
  "name": "B (English medium)"
}
```

Response `200`:

```json
{
  "id": "01a24076-1f93-7081-8678-730b5cb8dd78",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "parentId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
  "level": 4,
  "name": "B (English medium)",
  "code": "B",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-04T09:50:12.883Z",
  "updatedAt": "2026-12-04T09:50:12.974Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/classes/{id}</code></summary>

Request: `DELETE /api/v1/classes/01a24076-1fdd-70e1-91db-9fe5ea5b61d6`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/branches/{id}/sections</code></summary>

Request: `GET /api/v1/branches/01a24076-16f9-72f1-bee0-94ad6cd2ed3f/sections`

Response `200`:

```json
{
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "sections": [
    {
      "id": "01a24076-1fa4-78c3-87be-1e9096a7689a",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "parentId": "01a24076-1f19-7ed2-9d73-7a1c0398e57f",
      "level": 4,
      "name": "IIT-1",
      "code": "I1",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-04T09:50:12.901Z",
      "updatedAt": "2026-12-04T09:50:12.901Z",
      "path": "Junior (1st Year) › MPC › IIT-JEE Integrated"
    },
    {
      "id": "01a24076-1f81-7091-8a31-873a97993eb7",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "parentId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
      "level": 4,
      "name": "A",
      "code": "A",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-04T09:50:12.866Z",
      "updatedAt": "2026-12-04T09:50:12.866Z",
      "path": "Junior (1st Year) › MPC › Regular (IPE)"
    },
    {
      "id": "01a24076-1f93-7081-8678-730b5cb8dd78",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "parentId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
      "level": 4,
      "name": "B",
      "code": "B",
      "sortOrder": 0,
      "isActive": true,
      "builtIn": false,
      "longTerm": false,
      "placeholder": false,
      "nextClassId": null,
      "createdAt": "2026-12-04T09:50:12.883Z",
      "updatedAt": "2026-12-04T09:50:12.883Z",
      "path": "Junior (1st Year) › MPC › Regular (IPE)"
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/branches/{id}/sections</code></summary>

Request: `POST /api/v1/branches/01a24076-16f9-72f1-bee0-94ad6cd2ed3f/sections`

```json
{
  "parentId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
  "name": "A",
  "code": "A"
}
```

Response `201`:

```json
{
  "id": "01a24076-1f81-7091-8a31-873a97993eb7",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "parentId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
  "level": 4,
  "name": "A",
  "code": "A",
  "sortOrder": 0,
  "isActive": true,
  "builtIn": false,
  "longTerm": false,
  "placeholder": false,
  "nextClassId": null,
  "createdAt": "2026-12-04T09:50:12.866Z",
  "updatedAt": "2026-12-04T09:50:12.866Z"
}
```

</details>

<details><summary><code>PUT /api/v1/branches/{id}/groups</code></summary>

Request: `PUT /api/v1/branches/01a24076-16fd-76e3-8a53-b326ea7002e1/groups`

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
  "branchId": "01a24076-16fd-76e3-8a53-b326ea7002e1",
  "groups": [
    "MPC",
    "BIPC"
  ]
}
```

</details>

<details><summary><code>GET /api/v1/subjects</code></summary>

Request: `GET /api/v1/subjects`

Response `200`:

```json
[
  {
    "id": "01a24076-2036-7673-8438-188352780a44",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Botany",
    "code": "BOT",
    "isActive": true,
    "createdAt": "2026-12-04T09:50:13.046Z",
    "updatedAt": "2026-12-04T09:50:13.046Z",
    "_count": {
      "classes": 0
    }
  },
  {
    "id": "01a24076-202a-7541-8823-a2cf608e3000",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Chemistry",
    "code": "CHE",
    "isActive": true,
    "createdAt": "2026-12-04T09:50:13.034Z",
    "updatedAt": "2026-12-04T09:50:13.034Z",
    "_count": {
      "classes": 0
    }
  },
  {
    "id": "01a24076-2030-74c2-916e-ce3732978cc7",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "English (Paper I)",
    "code": "ENG",
    "isActive": true,
    "createdAt": "2026-12-04T09:50:13.040Z",
    "updatedAt": "2026-12-04T09:50:13.061Z",
    "_count": {
      "classes": 0
    }
  }
]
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
  "id": "01a24076-2015-73d0-84c5-e09509f51fda",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Mathematics IA",
  "code": "MATH1A",
  "isActive": true,
  "createdAt": "2026-12-04T09:50:13.014Z",
  "updatedAt": "2026-12-04T09:50:13.014Z"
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

<details><summary><code>PATCH /api/v1/subjects/{id}</code></summary>

Request: `PATCH /api/v1/subjects/01a24076-2030-74c2-916e-ce3732978cc7`

```json
{
  "name": "English (Paper I)"
}
```

Response `200`:

```json
{
  "id": "01a24076-2030-74c2-916e-ce3732978cc7",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "English (Paper I)",
  "code": "ENG",
  "isActive": true,
  "createdAt": "2026-12-04T09:50:13.040Z",
  "updatedAt": "2026-12-04T09:50:13.061Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/subjects/{id}</code></summary>

Request: `DELETE /api/v1/subjects/01a24076-203d-7ad2-9e37-82803d520123`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/subjects/{id}/chapters</code></summary>

Request: `GET /api/v1/subjects/01a24076-2015-73d0-84c5-e09509f51fda/chapters`

Response `200`:

```json
{
  "subject": {
    "id": "01a24076-2015-73d0-84c5-e09509f51fda",
    "code": "MATH1A",
    "name": "Mathematics IA"
  },
  "chapters": [
    {
      "id": "01a24076-205d-7262-b3bc-5ffcf26372e4",
      "name": "Functions",
      "sortOrder": 0,
      "isActive": true
    },
    {
      "id": "01a24076-205d-7262-b3bc-6002bb077126",
      "name": "Mathematical Induction",
      "sortOrder": 1,
      "isActive": true
    },
    {
      "id": "01a24076-205d-7262-b3bc-6010bcddb66b",
      "name": "Matrices",
      "sortOrder": 2,
      "isActive": true
    }
  ]
}
```

</details>

<details><summary><code>POST /api/v1/subjects/{id}/chapters</code></summary>

Request: `POST /api/v1/subjects/01a24076-2015-73d0-84c5-e09509f51fda/chapters`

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

<details><summary><code>PUT /api/v1/subjects/{id}/chapters/order</code></summary>

Request: `PUT /api/v1/subjects/01a24076-2015-73d0-84c5-e09509f51fda/chapters/order`

```json
{
  "chapterIds": [
    "01a24076-205d-7262-b3bc-602b1916c65c",
    "01a24076-205d-7262-b3bc-6010bcddb66b",
    "01a24076-205d-7262-b3bc-6002bb077126",
    "01a24076-205d-7262-b3bc-5ffcf26372e4"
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

Request: `PATCH /api/v1/chapters/01a24076-205d-7262-b3bc-5ffcf26372e4`

```json
{
  "name": "Functions and Relations"
}
```

Response `200`:

```json
{
  "id": "01a24076-205d-7262-b3bc-5ffcf26372e4",
  "name": "Functions and Relations",
  "sortOrder": 3,
  "isActive": true
}
```

</details>

<details><summary><code>DELETE /api/v1/chapters/{id}</code></summary>

Request: `DELETE /api/v1/chapters/01a24076-205d-7262-b3bc-602b1916c65c`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/classes/{id}/subjects</code></summary>

Request: `GET /api/v1/classes/01a24076-1f81-7091-8a31-873a97993eb7/subjects`

Response `200`:

```json
{
  "class": {
    "id": "01a24076-1f81-7091-8a31-873a97993eb7",
    "name": "A",
    "code": "A",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f"
  },
  "path": [
    {
      "id": "01a24076-16f3-7160-9877-3422314de4e5",
      "name": "Junior (1st Year)"
    },
    {
      "id": "01a24076-1ef1-78d0-baed-4c909010b692",
      "name": "MPC"
    },
    {
      "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
      "name": "Regular (IPE)"
    }
  ],
  "own": [],
  "inherited": [
    {
      "subject": {
        "id": "01a24076-2015-73d0-84c5-e09509f51fda",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "name": "Mathematics IA",
        "code": "MATH1A",
        "isActive": true,
        "createdAt": "2026-12-04T09:50:13.014Z",
        "updatedAt": "2026-12-04T09:50:13.014Z"
      },
      "from": {
        "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
        "name": "Regular (IPE)"
      }
    },
    {
      "subject": {
        "id": "01a24076-2022-7b22-a493-b0943e2ccb40",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "name": "Physics",
        "code": "PHY",
        "isActive": true,
        "createdAt": "2026-12-04T09:50:13.027Z",
        "updatedAt": "2026-12-04T09:50:13.027Z"
      },
      "from": {
        "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
        "name": "Regular (IPE)"
      }
    },
    {
      "subject": {
        "id": "01a24076-202a-7541-8823-a2cf608e3000",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "name": "Chemistry",
        "code": "CHE",
        "isActive": true,
        "createdAt": "2026-12-04T09:50:13.034Z",
        "updatedAt": "2026-12-04T09:50:13.034Z"
      },
      "from": {
        "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
        "name": "Regular (IPE)"
      }
    }
  ],
  "available": [
    {
      "id": "01a24076-2036-7673-8438-188352780a44",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "name": "Botany",
      "code": "BOT",
      "isActive": true,
      "createdAt": "2026-12-04T09:50:13.046Z",
      "updatedAt": "2026-12-04T09:50:13.046Z"
    },
    {
      "id": "01a24076-202a-7541-8823-a2cf608e3000",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "name": "Chemistry",
      "code": "CHE",
      "isActive": true,
      "createdAt": "2026-12-04T09:50:13.034Z",
      "updatedAt": "2026-12-04T09:50:13.034Z"
    },
    {
      "id": "01a24076-2030-74c2-916e-ce3732978cc7",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "name": "English (Paper I)",
      "code": "ENG",
      "isActive": true,
      "createdAt": "2026-12-04T09:50:13.040Z",
      "updatedAt": "2026-12-04T09:50:13.061Z"
    }
  ]
}
```

</details>

<details><summary><code>PUT /api/v1/classes/{id}/subjects</code></summary>

Request: `PUT /api/v1/classes/01a24076-1ef4-7730-b2d7-da87d9d7bd18/subjects`

```json
{
  "subjectIds": [
    "01a24076-2015-73d0-84c5-e09509f51fda",
    "01a24076-2022-7b22-a493-b0943e2ccb40",
    "01a24076-202a-7541-8823-a2cf608e3000",
    "01a24076-2030-74c2-916e-ce3732978cc7"
  ]
}
```

Response `200`:

```json
[
  {
    "id": "01a24076-2015-73d0-84c5-e09509f51fda",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Mathematics IA",
    "code": "MATH1A",
    "isActive": true,
    "createdAt": "2026-12-04T09:50:13.014Z",
    "updatedAt": "2026-12-04T09:50:13.014Z"
  },
  {
    "id": "01a24076-2022-7b22-a493-b0943e2ccb40",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Physics",
    "code": "PHY",
    "isActive": true,
    "createdAt": "2026-12-04T09:50:13.027Z",
    "updatedAt": "2026-12-04T09:50:13.027Z"
  },
  {
    "id": "01a24076-202a-7541-8823-a2cf608e3000",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Chemistry",
    "code": "CHE",
    "isActive": true,
    "createdAt": "2026-12-04T09:50:13.034Z",
    "updatedAt": "2026-12-04T09:50:13.034Z"
  }
]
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
      "id": "01a24076-20cc-71a0-b205-ed253a6701c3",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "branchId": null,
      "name": "Sankranti",
      "startsOn": "2027-01-13T00:00:00.000Z",
      "endsOn": "2027-01-16T00:00:00.000Z",
      "createdAt": "2026-12-04T09:50:13.196Z",
      "updatedAt": "2026-12-04T09:50:13.196Z",
      "branch": null
    }
  ]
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
  "id": "01a24076-20cc-71a0-b205-ed253a6701c3",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": null,
  "name": "Sankranti",
  "startsOn": "2027-01-13T00:00:00.000Z",
  "endsOn": "2027-01-16T00:00:00.000Z",
  "createdAt": "2026-12-04T09:50:13.196Z",
  "updatedAt": "2026-12-04T09:50:13.196Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/holidays/{id}</code></summary>

Request: `DELETE /api/v1/holidays/01a24076-20d6-7590-a761-9d7313828aa9`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

## Students

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/students` | List and search students | Permission `students.student.view` |
| `POST` | `/api/v1/students` | Admit a student | Permission `students.student.create` |
| `POST` | `/api/v1/students/import` | Import students into a section (check first with dryRun) | Permission `students.student.import` |
| `GET` | `/api/v1/students/imports` | List student imports (IMP-0001 …) | Permission `students.student.import` |
| `GET` | `/api/v1/students/imports/{id}` | One student import with its excluded rows | Permission `students.student.import` |
| `GET` | `/api/v1/students/{id}` | Get a student with guardians and placements | Permission `students.student.view` |
| `PATCH` | `/api/v1/students/{id}` | Edit a student | Permission `students.student.update` |
| `DELETE` | `/api/v1/students/{id}` | Delete a student entered by mistake | Permission `students.student.delete` |
| `POST` | `/api/v1/students/{id}/leave` | Record that a student left (transferred, discontinued, completed) | Permission `students.student.update` |
| `POST` | `/api/v1/students/{id}/readmit` | Readmit a student who left | Permission `students.student.update` |
| `POST` | `/api/v1/students/{id}/change-section` | Move a student to another section | Permission `students.enrolment.transfer` |
| `POST` | `/api/v1/students/{id}/change-branch` | Move a student to another branch | Permission `students.enrolment.transfer` |
| `GET` | `/api/v1/guardians` | Find guardians by phone | Permission `students.student.view` |
| `POST` | `/api/v1/students/{id}/guardians` | Add a guardian to a student | Permission `students.student.update` |
| `PATCH` | `/api/v1/students/{id}/guardians/{guardianId}` | Edit a student's guardian | Permission `students.student.update` |
| `DELETE` | `/api/v1/students/{id}/guardians/{guardianId}` | Remove a guardian from a student | Permission `students.student.update` |
| `POST` | `/api/v1/students/{id}/enrolments` | Place a student in a section | Permission `students.student.update` |
| `PATCH` | `/api/v1/students/{id}/enrolments/{enrolmentId}` | Change a roll number | Permission `students.student.update` |
| `GET` | `/api/v1/promotions/preview` | Preview a promotion to the next year | Permission `students.enrolment.promote` |
| `POST` | `/api/v1/promotions` | Promote students to the next year | Permission `students.enrolment.promote` |
| `GET` | `/api/v1/promotions` | List promotions | Permission `students.enrolment.promote` |
| `POST` | `/api/v1/promotions/{id}/undo` | Undo a promotion | Permission `students.enrolment.promote` |
| `PUT` | `/api/v1/organization/admission-numbering` | Set how admission numbers are made | Permission `students.settings.update` |

<details><summary><code>GET /api/v1/students</code></summary>

Request: `GET /api/v1/students?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a24077-19cc-7042-8222-a71c26689fb1",
      "admissionNo": "SVJC/26/0001",
      "fullName": "Aarav Reddy",
      "surname": "Reddy",
      "gender": "MALE",
      "phone": "9000000001",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
          "name": "2026-27"
        },
        "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
        "rollNo": null,
        "status": "ACTIVE"
      }
    },
    {
      "id": "01a24077-1a18-7300-850e-dfc523780dbf",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "surname": "Sharma",
      "gender": "FEMALE",
      "phone": "9000000002",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
          "name": "2026-27"
        },
        "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
        "rollNo": null,
        "status": "ACTIVE"
      }
    },
    {
      "id": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
      "admissionNo": "SVJC/26/0003",
      "fullName": "Charan Naidu",
      "surname": "Naidu",
      "gender": "MALE",
      "phone": "9000000003",
      "status": "ACTIVE",
      "topRanker": false,
      "learnerLevel": null,
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "placement": {
        "academicYear": {
          "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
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

<details><summary><code>POST /api/v1/students</code></summary>

Request: `POST /api/v1/students`

```json
{
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "admissionDate": "2026-06-10",
  "enrolment": {
    "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
    "classId": "01a24076-1f81-7091-8a31-873a97993eb7"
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
  "id": "01a24077-19cc-7042-8222-a71c26689fb1",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "createdAt": "2026-12-04T09:51:16.940Z",
  "updatedAt": "2026-12-04T09:51:16.940Z",
  "guardians": [
    {
      "id": "01a24077-19d6-79e2-a606-5bad48118430",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "guardianId": "01a24077-19d2-7cb1-937c-687dde420b6d",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a24077-19d2-7cb1-937c-687dde420b6d",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-04T09:51:16.946Z",
        "updatedAt": "2026-12-04T09:51:16.946Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a24077-19cc-7042-8222-a7396d8bf871",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "classId": "01a24076-1f81-7091-8a31-873a97993eb7",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-04T09:51:16.940Z",
      "updatedAt": "2026-12-04T09:51:16.940Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1ef1-78d0-baed-4c909010b692",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a24077-19cc-7042-8222-a72efa3de2e4",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:16.940Z"
    }
  ],
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

<details><summary><code>POST /api/v1/students/import</code></summary>

Request: `POST /api/v1/students/import`

```json
{
  "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "sectionId": "01a24076-1f93-7081-8678-730b5cb8dd78",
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
    "id": "01a24077-1be4-7b81-8223-4d6a1491e719",
    "code": "IMP-0001"
  }
}
```

</details>

<details><summary><code>GET /api/v1/students/imports</code></summary>

Request: `GET /api/v1/students/imports?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
{
  "items": [
    {
      "id": "01a24077-1be4-7b81-8223-4d6a1491e719",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "number": 1,
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "sectionId": "01a24076-1f93-7081-8678-730b5cb8dd78",
      "fileName": "section-b.csv",
      "totalRows": 2,
      "importedCount": 1,
      "excludedCount": 1,
      "importedBy": "01a24076-22a7-7591-b11f-5b1916029888",
      "createdAt": "2026-12-04T09:51:17.476Z",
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

<details><summary><code>GET /api/v1/students/imports/{id}</code></summary>

Request: `GET /api/v1/students/imports/01a24077-1be4-7b81-8223-4d6a1491e719`

Response `200`:

```json
{
  "id": "01a24077-1be4-7b81-8223-4d6a1491e719",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "number": 1,
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "sectionId": "01a24076-1f93-7081-8678-730b5cb8dd78",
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
  "importedBy": "01a24076-22a7-7591-b11f-5b1916029888",
  "createdAt": "2026-12-04T09:51:17.476Z",
  "code": "IMP-0001",
  "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
  "branchName": "KPHB Campus",
  "academicYearName": "2026-27",
  "importedByName": "Naveen DTP",
  "students": [
    {
      "id": "01a24077-1be8-77a1-b608-f74854a6ae75",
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

<details><summary><code>GET /api/v1/students/{id}</code></summary>

Request: `GET /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1`

Response `200`:

```json
{
  "id": "01a24077-19cc-7042-8222-a71c26689fb1",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "createdAt": "2026-12-04T09:51:16.940Z",
  "updatedAt": "2026-12-04T09:51:16.940Z",
  "guardians": [
    {
      "id": "01a24077-19d6-79e2-a606-5bad48118430",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "guardianId": "01a24077-19d2-7cb1-937c-687dde420b6d",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a24077-19d2-7cb1-937c-687dde420b6d",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-04T09:51:16.946Z",
        "updatedAt": "2026-12-04T09:51:16.946Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a24077-19cc-7042-8222-a7396d8bf871",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "classId": "01a24076-1f81-7091-8a31-873a97993eb7",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-04T09:51:16.940Z",
      "updatedAt": "2026-12-04T09:51:16.940Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1ef1-78d0-baed-4c909010b692",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a24077-19cc-7042-8222-a72efa3de2e4",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:16.940Z"
    }
  ],
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

Request: `GET /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1`

Response `404`:

```json
{
  "message": "Student not found",
  "error": "Not Found",
  "statusCode": 404
}
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}</code></summary>

Request: `PATCH /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1`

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
  "id": "01a24077-19cc-7042-8222-a71c26689fb1",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "createdAt": "2026-12-04T09:51:16.940Z",
  "updatedAt": "2026-12-04T09:51:17.303Z",
  "guardians": [
    {
      "id": "01a24077-19d6-79e2-a606-5bad48118430",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "guardianId": "01a24077-19d2-7cb1-937c-687dde420b6d",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a24077-19d2-7cb1-937c-687dde420b6d",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "fullName": "Srinivas Reddy",
        "phone": "9000000001",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-04T09:51:16.946Z",
        "updatedAt": "2026-12-04T09:51:16.946Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a24077-19cc-7042-8222-a7396d8bf871",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "classId": "01a24076-1f81-7091-8a31-873a97993eb7",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": null,
      "reason": "Admission",
      "createdAt": "2026-12-04T09:51:16.940Z",
      "updatedAt": "2026-12-04T09:51:16.940Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1ef1-78d0-baed-4c909010b692",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a24077-19cc-7042-8222-a72efa3de2e4",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:16.940Z"
    }
  ],
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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

Request: `DELETE /api/v1/students/01a24077-1e04-7910-a19d-f376075c58f4`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/leave</code></summary>

Request: `POST /api/v1/students/01a24077-1ac7-7720-aaaf-db33bd4fb5b2/leave`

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
  "id": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "createdAt": "2026-12-04T09:51:17.192Z",
  "updatedAt": "2026-12-04T09:51:17.948Z",
  "guardians": [
    {
      "id": "01a24077-1acc-7853-97a1-6729d7ab2978",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "guardianId": "01a24077-1aca-72d3-bb23-f3decbee642c",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a24077-1aca-72d3-bb23-f3decbee642c",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "fullName": "Krishna Varma",
        "phone": "9000000005",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-04T09:51:17.195Z",
        "updatedAt": "2026-12-04T09:51:17.195Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a24077-1ac7-7720-aaaf-db52e5364f2b",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "classId": "01a24076-1fa4-78c3-87be-1e9096a7689a",
      "rollNo": null,
      "status": "LEFT",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-08-31T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-04T09:51:17.192Z",
      "updatedAt": "2026-12-04T09:51:17.946Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1ef1-78d0-baed-4c909010b692",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a24076-1f19-7ed2-9d73-7a1c0398e57f",
          "name": "IIT-JEE Integrated",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a24077-1dbd-7fa0-9d67-15bf184a61c9",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "fromStatus": "ACTIVE",
      "toStatus": "TRANSFERRED",
      "effectiveOn": "2026-08-31T00:00:00.000Z",
      "reason": "Moved to Vijayawada",
      "destination": "Vijayawada",
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:17.950Z"
    },
    {
      "id": "01a24077-1ac7-7720-aaaf-db4dbb02f6ec",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:17.192Z"
    }
  ],
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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

Request: `POST /api/v1/students/01a24077-1ac7-7720-aaaf-db33bd4fb5b2/readmit`

```json
{
  "effectiveOn": "2026-09-15",
  "reason": "Came back"
}
```

Response `200`:

```json
{
  "id": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "createdAt": "2026-12-04T09:51:17.192Z",
  "updatedAt": "2026-12-04T09:51:17.985Z",
  "guardians": [
    {
      "id": "01a24077-1acc-7853-97a1-6729d7ab2978",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "guardianId": "01a24077-1aca-72d3-bb23-f3decbee642c",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a24077-1aca-72d3-bb23-f3decbee642c",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "fullName": "Krishna Varma",
        "phone": "9000000005",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-04T09:51:17.195Z",
        "updatedAt": "2026-12-04T09:51:17.195Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a24077-1ac7-7720-aaaf-db52e5364f2b",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "classId": "01a24076-1fa4-78c3-87be-1e9096a7689a",
      "rollNo": null,
      "status": "LEFT",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-08-31T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-04T09:51:17.192Z",
      "updatedAt": "2026-12-04T09:51:17.946Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1ef1-78d0-baed-4c909010b692",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a24076-1f19-7ed2-9d73-7a1c0398e57f",
          "name": "IIT-JEE Integrated",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a24077-1de2-7bd1-84cf-b9afa57d4de0",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "fromStatus": "TRANSFERRED",
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-09-15T00:00:00.000Z",
      "reason": "Came back",
      "destination": null,
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:17.986Z"
    },
    {
      "id": "01a24077-1dbd-7fa0-9d67-15bf184a61c9",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "fromStatus": "ACTIVE",
      "toStatus": "TRANSFERRED",
      "effectiveOn": "2026-08-31T00:00:00.000Z",
      "reason": "Moved to Vijayawada",
      "destination": "Vijayawada",
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:17.950Z"
    },
    {
      "id": "01a24077-1ac7-7720-aaaf-db4dbb02f6ec",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1ac7-7720-aaaf-db33bd4fb5b2",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:17.192Z"
    }
  ],
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "KPHB Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/change-section</code></summary>

Request: `POST /api/v1/students/01a24077-1a50-7ac1-9b8c-7d97020e4422/change-section`

```json
{
  "classId": "01a24076-1f93-7081-8678-730b5cb8dd78",
  "effectiveOn": "2026-07-01",
  "reason": "Medium change",
  "rollNo": "30"
}
```

Response `200`:

```json
{
  "id": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "createdAt": "2026-12-04T09:51:17.073Z",
  "updatedAt": "2026-12-04T09:51:17.073Z",
  "guardians": [
    {
      "id": "01a24077-1a55-7933-b0f8-bf86df6a63e4",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
      "guardianId": "01a24077-1a53-7002-87f2-57815271fe3b",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a24077-1a53-7002-87f2-57815271fe3b",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "fullName": "Venkat Naidu",
        "phone": "9000000003",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-04T09:51:17.075Z",
        "updatedAt": "2026-12-04T09:51:17.075Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a24077-1d75-7d70-bd62-88a25a7a6504",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "classId": "01a24076-1f93-7081-8678-730b5cb8dd78",
      "rollNo": "30",
      "status": "ACTIVE",
      "enrolledOn": "2026-07-01T00:00:00.000Z",
      "endedOn": null,
      "reason": "Medium change",
      "createdAt": "2026-12-04T09:51:17.877Z",
      "updatedAt": "2026-12-04T09:51:17.877Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1ef1-78d0-baed-4c909010b692",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    },
    {
      "id": "01a24077-1a50-7ac1-9b8c-7db625d57c50",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "classId": "01a24076-1f81-7091-8a31-873a97993eb7",
      "rollNo": null,
      "status": "MOVED",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-06-30T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-04T09:51:17.073Z",
      "updatedAt": "2026-12-04T09:51:17.876Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1ef1-78d0-baed-4c909010b692",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a24077-1a50-7ac1-9b8c-7da082f9ca15",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:17.073Z"
    }
  ],
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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

Request: `POST /api/v1/students/01a24077-1a8f-7400-9baf-f6416237f391/change-branch`

```json
{
  "branchId": "01a24076-16fd-76e3-8a53-b326ea7002e1",
  "classId": "01a24076-1fb8-76e0-baea-e6385b0c9e1c",
  "effectiveOn": "2026-07-01",
  "reason": "Family moved to Ameerpet"
}
```

Response `200`:

```json
{
  "id": "01a24077-1a8f-7400-9baf-f6416237f391",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16fd-76e3-8a53-b326ea7002e1",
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
  "createdAt": "2026-12-04T09:51:17.136Z",
  "updatedAt": "2026-12-04T09:51:17.922Z",
  "guardians": [
    {
      "id": "01a24077-1a94-72b2-9196-007e58d8f570",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1a8f-7400-9baf-f6416237f391",
      "guardianId": "01a24077-1a92-7be2-a683-155638a6c532",
      "relation": "FATHER",
      "isPrimary": true,
      "guardian": {
        "id": "01a24077-1a92-7be2-a683-155638a6c532",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "fullName": "Mohan Rao",
        "phone": "9000000004",
        "email": null,
        "occupation": null,
        "createdAt": "2026-12-04T09:51:17.138Z",
        "updatedAt": "2026-12-04T09:51:17.138Z",
        "login": null
      }
    }
  ],
  "enrolments": [
    {
      "id": "01a24077-1da0-7562-bc9d-351667e52d05",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1a8f-7400-9baf-f6416237f391",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16fd-76e3-8a53-b326ea7002e1",
      "classId": "01a24076-1fb8-76e0-baea-e6385b0c9e1c",
      "rollNo": null,
      "status": "ACTIVE",
      "enrolledOn": "2026-07-01T00:00:00.000Z",
      "endedOn": null,
      "reason": "Family moved to Ameerpet",
      "createdAt": "2026-12-04T09:51:17.921Z",
      "updatedAt": "2026-12-04T09:51:17.921Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16fd-76e3-8a53-b326ea7002e1",
        "name": "Ameerpet Campus"
      },
      "section": "Junior (1st Year) › BiPC › Regular (IPE) › A",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1efa-7e50-99a8-a219a27f1cda",
          "name": "BiPC",
          "level": 2
        },
        {
          "id": "01a24076-1efc-7432-996e-dc389cdd28eb",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    },
    {
      "id": "01a24077-1a90-7083-9cd6-5382eedfe75a",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1a8f-7400-9baf-f6416237f391",
      "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "classId": "01a24076-1f93-7081-8678-730b5cb8dd78",
      "rollNo": null,
      "status": "MOVED",
      "enrolledOn": "2026-06-10T00:00:00.000Z",
      "endedOn": "2026-06-30T00:00:00.000Z",
      "reason": "Admission",
      "createdAt": "2026-12-04T09:51:17.136Z",
      "updatedAt": "2026-12-04T09:51:17.920Z",
      "academicYear": {
        "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
        "name": "2026-27",
        "status": "ACTIVE"
      },
      "branch": {
        "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
        "name": "KPHB Campus"
      },
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "path": [
        {
          "id": "01a24076-16f3-7160-9877-3422314de4e5",
          "name": "Junior (1st Year)",
          "level": 1
        },
        {
          "id": "01a24076-1ef1-78d0-baed-4c909010b692",
          "name": "MPC",
          "level": 2
        },
        {
          "id": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
          "name": "Regular (IPE)",
          "level": 3
        }
      ]
    }
  ],
  "statusChanges": [
    {
      "id": "01a24077-1a90-7083-9cd6-537ea6bf5e82",
      "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
      "studentId": "01a24077-1a8f-7400-9baf-f6416237f391",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "effectiveOn": "2026-06-10T00:00:00.000Z",
      "reason": "Admission",
      "destination": null,
      "changedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
      "changedAt": "2026-12-04T09:51:17.136Z"
    }
  ],
  "branch": {
    "id": "01a24076-16fd-76e3-8a53-b326ea7002e1",
    "name": "Ameerpet Campus",
    "status": "ACTIVE"
  },
  "login": null,
  "sensitiveVisible": true,
  "importedFrom": null
}
```

</details>

<details><summary><code>GET /api/v1/guardians</code></summary>

Request: `GET /api/v1/guardians?phone=9000000001`

Response `200`:

```json
[
  {
    "id": "01a24077-19d2-7cb1-937c-687dde420b6d",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "fullName": "Srinivas Reddy",
    "phone": "9000000001",
    "email": null,
    "occupation": null,
    "createdAt": "2026-12-04T09:51:16.946Z",
    "updatedAt": "2026-12-04T09:51:16.946Z",
    "students": [
      {
        "id": "01a24077-19d6-79e2-a606-5bad48118430",
        "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
        "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
        "guardianId": "01a24077-19d2-7cb1-937c-687dde420b6d",
        "relation": "FATHER",
        "isPrimary": true,
        "student": {
          "id": "01a24077-19cc-7042-8222-a71c26689fb1",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f"
        }
      }
    ]
  }
]
```

</details>

<details><summary><code>POST /api/v1/students/{id}/guardians</code></summary>

Request: `POST /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/guardians`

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
  "id": "01a24077-1b57-72f1-af3b-aec37faa24f3",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
  "guardianId": "01a24077-1b55-75a1-8288-ba0663f70838",
  "relation": "MOTHER",
  "isPrimary": false,
  "guardian": {
    "id": "01a24077-1b55-75a1-8288-ba0663f70838",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "fullName": "Padma Reddy",
    "phone": "9000000011",
    "email": null,
    "occupation": null,
    "createdAt": "2026-12-04T09:51:17.334Z",
    "updatedAt": "2026-12-04T09:51:17.334Z"
  }
}
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}/guardians/{guardianId}</code></summary>

Request: `PATCH /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/guardians/01a24077-1b55-75a1-8288-ba0663f70838`

```json
{
  "occupation": "Teacher"
}
```

Response `200`:

```json
{
  "id": "01a24077-1b57-72f1-af3b-aec37faa24f3",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
  "guardianId": "01a24077-1b55-75a1-8288-ba0663f70838",
  "relation": "MOTHER",
  "isPrimary": false,
  "guardian": {
    "id": "01a24077-1b55-75a1-8288-ba0663f70838",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "fullName": "Padma Reddy",
    "phone": "9000000011",
    "email": null,
    "occupation": "Teacher",
    "createdAt": "2026-12-04T09:51:17.334Z",
    "updatedAt": "2026-12-04T09:51:17.347Z"
  }
}
```

</details>

<details><summary><code>DELETE /api/v1/students/{id}/guardians/{guardianId}</code></summary>

Request: `DELETE /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/guardians/01a24077-1b55-75a1-8288-ba0663f70838`

Response `200`:

```json
{
  "removed": true
}
```

</details>

<details><summary><code>POST /api/v1/students/{id}/enrolments</code></summary>

Request: `POST /api/v1/students/01a24077-2c56-7062-a3ca-a6578652925d/enrolments`

```json
{
  "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "classId": "01a24076-1f81-7091-8a31-873a97993eb7",
  "rollNo": "40"
}
```

Response `201`:

```json
{
  "id": "01a24077-2c7e-78e3-9879-93d9a7f5702c",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "studentId": "01a24077-2c56-7062-a3ca-a6578652925d",
  "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "classId": "01a24076-1f81-7091-8a31-873a97993eb7",
  "rollNo": "40",
  "status": "ACTIVE",
  "enrolledOn": "2026-12-04T00:00:00.000Z",
  "endedOn": null,
  "reason": null,
  "createdAt": "2026-12-04T09:51:21.726Z",
  "updatedAt": "2026-12-04T09:51:21.726Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}/enrolments/{enrolmentId}</code></summary>

Request: `PATCH /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/enrolments/01a24077-19cc-7042-8222-a7396d8bf871`

```json
{
  "rollNo": "101"
}
```

Response `200`:

```json
{
  "id": "01a24077-19cc-7042-8222-a7396d8bf871",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
  "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "classId": "01a24076-1f81-7091-8a31-873a97993eb7",
  "rollNo": "101",
  "status": "ACTIVE",
  "enrolledOn": "2026-06-10T00:00:00.000Z",
  "endedOn": null,
  "reason": "Admission",
  "createdAt": "2026-12-04T09:51:16.940Z",
  "updatedAt": "2026-12-04T09:51:17.388Z"
}
```

</details>

<details><summary><code>GET /api/v1/promotions/preview</code></summary>

Request: `GET /api/v1/promotions/preview?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f&fromYearId=01a24076-1e86-7430-8166-a1a10e93fd15&toYearId=01a24076-1e99-7382-bf88-339f490a7ced`

Response `200`:

```json
{
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "KPHB Campus"
  },
  "fromYear": {
    "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
    "name": "2026-27"
  },
  "toYear": {
    "id": "01a24076-1e99-7382-bf88-339f490a7ced",
    "name": "2027-28 (planned)"
  },
  "rows": [
    {
      "from": {
        "id": "01a24076-1f81-7091-8a31-873a97993eb7",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "suggestion": {
        "kind": "section",
        "sectionId": "01a24076-1fcb-7d90-a03c-bae77ae25f93"
      },
      "nextPlace": {
        "id": "01a24076-1ef8-7571-ba3e-a592575a52ff",
        "label": "Senior (2nd Year) › MPC › Regular (IPE)"
      },
      "yearClassId": "01a24076-16f3-7160-9877-3422314de4e5",
      "nextYearClassId": "01a24076-16f5-7600-a08a-29fa5fb90187",
      "section": {
        "name": "A",
        "code": "A"
      },
      "students": [
        {
          "id": "01a24077-19cc-7042-8222-a71c26689fb1",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "rollNo": "101"
        },
        {
          "id": "01a24077-1a18-7300-850e-dfc523780dbf",
          "fullName": "Bhavya Sharma",
          "admissionNo": "SVJC/26/0002",
          "rollNo": null
        }
      ],
      "alreadyPlaced": 0
    },
    {
      "from": {
        "id": "01a24076-1f93-7081-8678-730b5cb8dd78",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)"
      },
      "suggestion": {
        "kind": "choose"
      },
      "nextPlace": {
        "id": "01a24076-1ef8-7571-ba3e-a592575a52ff",
        "label": "Senior (2nd Year) › MPC › Regular (IPE)"
      },
      "yearClassId": "01a24076-16f3-7160-9877-3422314de4e5",
      "nextYearClassId": "01a24076-16f5-7600-a08a-29fa5fb90187",
      "section": {
        "name": "B (English medium)",
        "code": "B"
      },
      "students": [
        {
          "id": "01a24077-1be8-77a1-b608-f74854a6ae75",
          "fullName": "Gopi Krishna",
          "admissionNo": "SVJC/26/0007",
          "rollNo": "21"
        },
        {
          "id": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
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
      "id": "01a24076-1fa4-78c3-87be-1e9096a7689a",
      "label": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "yearClassId": "01a24076-16f3-7160-9877-3422314de4e5",
      "yearLabel": "Junior (1st Year)"
    },
    {
      "id": "01a24076-1f81-7091-8a31-873a97993eb7",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "yearClassId": "01a24076-16f3-7160-9877-3422314de4e5",
      "yearLabel": "Junior (1st Year)"
    },
    {
      "id": "01a24076-1f93-7081-8678-730b5cb8dd78",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "yearClassId": "01a24076-16f3-7160-9877-3422314de4e5",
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
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "fromYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "toYearId": "01a24076-1e99-7382-bf88-339f490a7ced",
  "mapping": [
    {
      "fromSectionId": "01a24076-1f81-7091-8a31-873a97993eb7",
      "toSectionId": "01a24076-1fcb-7d90-a03c-bae77ae25f93"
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
  "runId": "01a24077-2c18-79f3-8a39-d6ecd8beae24"
}
```

</details>

<details><summary><code>GET /api/v1/promotions</code></summary>

Request: `GET /api/v1/promotions?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
[
  {
    "id": "01a24077-2c18-79f3-8a39-d6ecd8beae24",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "fromYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
    "toYearId": "01a24076-1e99-7382-bf88-339f490a7ced",
    "promoted": 2,
    "completed": 0,
    "createdBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
    "createdAt": "2026-12-04T09:51:21.624Z",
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

Request: `POST /api/v1/promotions/01a24077-2c18-79f3-8a39-d6ecd8beae24/undo`

Response `200`:

```json
{
  "undone": 2
}
```

</details>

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

## Students: documents

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/document-types` | List document types | Permission `students.document.view` |
| `POST` | `/api/v1/document-types` | Create a document type | Permission `students.settings.update` |
| `PATCH` | `/api/v1/document-types/{id}` | Edit a document type | Permission `students.settings.update` |
| `DELETE` | `/api/v1/document-types/{id}` | Delete a document type | Permission `students.settings.update` |
| `GET` | `/api/v1/students/{id}/documents` | List a student's documents | Permission `students.document.view` |
| `POST` | `/api/v1/students/{id}/documents` | Upload a student's document (PDF, JPEG or PNG) | Permission `students.document.create` |
| `PATCH` | `/api/v1/students/{id}/documents/{docId}` | Verify or reject a document | Permission `students.document.update` |
| `DELETE` | `/api/v1/students/{id}/documents/{docId}` | Delete a document | Permission `students.document.delete` |
| `GET` | `/api/v1/students/{id}/documents/{docId}/file` | Download a document | Permission `students.document.view` |
| `GET` | `/api/v1/portal/students/{id}/documents` | Portal: a child's documents | Parent or student (portal login) |
| `GET` | `/api/v1/portal/students/{id}/documents/{docId}/file` | Portal: download a child's document | Parent or student (portal login) |

<details><summary><code>GET /api/v1/document-types</code></summary>

Request: `GET /api/v1/document-types`

Response `200`:

```json
[
  {
    "id": "01a24077-1982-7a63-a72e-94afabef8781",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Passport photo",
    "isRequired": true,
    "visibleInPortal": false,
    "isActive": true,
    "createdAt": "2026-12-04T09:51:16.867Z",
    "updatedAt": "2026-12-04T09:51:16.882Z",
    "_count": {
      "documents": 0
    }
  },
  {
    "id": "01a24077-197b-7700-892c-7c50a89b5df8",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Transfer certificate",
    "isRequired": true,
    "visibleInPortal": true,
    "isActive": true,
    "createdAt": "2026-12-04T09:51:16.860Z",
    "updatedAt": "2026-12-04T09:51:16.860Z",
    "_count": {
      "documents": 0
    }
  }
]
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
  "id": "01a24077-197b-7700-892c-7c50a89b5df8",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Transfer certificate",
  "isRequired": true,
  "visibleInPortal": true,
  "isActive": true,
  "createdAt": "2026-12-04T09:51:16.860Z",
  "updatedAt": "2026-12-04T09:51:16.860Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/document-types/{id}</code></summary>

Request: `PATCH /api/v1/document-types/01a24077-1982-7a63-a72e-94afabef8781`

```json
{
  "isRequired": true
}
```

Response `200`:

```json
{
  "id": "01a24077-1982-7a63-a72e-94afabef8781",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Passport photo",
  "isRequired": true,
  "visibleInPortal": false,
  "isActive": true,
  "createdAt": "2026-12-04T09:51:16.867Z",
  "updatedAt": "2026-12-04T09:51:16.882Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/document-types/{id}</code></summary>

Request: `DELETE /api/v1/document-types/01a24077-1989-7813-8bc5-ad781c5138d5`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}/documents</code></summary>

Request: `GET /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/documents`

Response `200`:

```json
{
  "documents": [
    {
      "id": "01a24077-1c3f-7213-b764-54d745fe212b",
      "status": "UPLOADED",
      "note": null,
      "uploadedByName": "Lakshmi Prasad",
      "verifiedByName": null,
      "verifiedAt": null,
      "createdAt": "2026-12-04T09:51:17.567Z",
      "documentType": {
        "id": "01a24077-1982-7a63-a72e-94afabef8781",
        "name": "Passport photo",
        "visibleInPortal": false
      },
      "file": {
        "id": "01a24077-1c3d-7ad1-a5ef-3f37bd59782e",
        "originalName": "photo.png",
        "mimeType": "image/png",
        "sizeBytes": 70
      }
    },
    {
      "id": "01a24077-1c2c-71c2-aa16-0dc3d9ba8d3d",
      "status": "UPLOADED",
      "note": null,
      "uploadedByName": "Lakshmi Prasad",
      "verifiedByName": null,
      "verifiedAt": null,
      "createdAt": "2026-12-04T09:51:17.548Z",
      "documentType": {
        "id": "01a24077-197b-7700-892c-7c50a89b5df8",
        "name": "Transfer certificate",
        "visibleInPortal": true
      },
      "file": {
        "id": "01a24077-1c28-7c33-b1d1-de6101051017",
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

<details><summary><code>POST /api/v1/students/{id}/documents</code></summary>

Request: `POST /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/documents`

Form fields (multipart):
```
{
  "documentTypeId": "01a24077-197b-7700-892c-7c50a89b5df8",
  "file": "<file transfer-certificate.pdf>"
}
```

Response `201`:

```json
{
  "id": "01a24077-1c2c-71c2-aa16-0dc3d9ba8d3d",
  "status": "UPLOADED",
  "note": null,
  "uploadedByName": "Lakshmi Prasad",
  "verifiedByName": null,
  "verifiedAt": null,
  "createdAt": "2026-12-04T09:51:17.548Z",
  "documentType": {
    "id": "01a24077-197b-7700-892c-7c50a89b5df8",
    "name": "Transfer certificate",
    "visibleInPortal": true
  },
  "file": {
    "id": "01a24077-1c28-7c33-b1d1-de6101051017",
    "originalName": "transfer-certificate.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 125
  }
}
```

</details>

<details><summary><code>PATCH /api/v1/students/{id}/documents/{docId}</code></summary>

Request: `PATCH /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/documents/01a24077-1c2c-71c2-aa16-0dc3d9ba8d3d`

```json
{
  "status": "VERIFIED",
  "note": "Original seen"
}
```

Response `200`:

```json
{
  "id": "01a24077-1c2c-71c2-aa16-0dc3d9ba8d3d",
  "status": "VERIFIED",
  "note": "Original seen",
  "uploadedByName": "Lakshmi Prasad",
  "verifiedByName": "Lakshmi Prasad",
  "verifiedAt": "2026-12-04T09:51:17.589Z",
  "createdAt": "2026-12-04T09:51:17.548Z",
  "documentType": {
    "id": "01a24077-197b-7700-892c-7c50a89b5df8",
    "name": "Transfer certificate",
    "visibleInPortal": true
  },
  "file": {
    "id": "01a24077-1c28-7c33-b1d1-de6101051017",
    "originalName": "transfer-certificate.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 125
  }
}
```

</details>

<details><summary><code>DELETE /api/v1/students/{id}/documents/{docId}</code></summary>

Request: `DELETE /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/documents/01a24077-1c3f-7213-b764-54d745fe212b`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/students/{id}/documents/{docId}/file</code></summary>

Request: `GET /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/documents/01a24077-1c2c-71c2-aa16-0dc3d9ba8d3d/file`

Response `200`:

A file: `application/pdf`, 125 bytes, `attachment; filename*=UTF-8''transfer-certificate.pdf`.

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/documents</code></summary>

Request: `GET /api/v1/portal/students/01a24077-19cc-7042-8222-a71c26689fb1/documents`

Response `200`:

```json
[
  {
    "id": "01a24077-1c2c-71c2-aa16-0dc3d9ba8d3d",
    "status": "VERIFIED",
    "note": "Original seen",
    "uploadedByName": "Lakshmi Prasad",
    "verifiedByName": "Lakshmi Prasad",
    "verifiedAt": "2026-12-04T09:51:17.589Z",
    "createdAt": "2026-12-04T09:51:17.548Z",
    "documentType": {
      "id": "01a24077-197b-7700-892c-7c50a89b5df8",
      "name": "Transfer certificate",
      "visibleInPortal": true
    },
    "file": {
      "id": "01a24077-1c28-7c33-b1d1-de6101051017",
      "originalName": "transfer-certificate.pdf",
      "mimeType": "application/pdf",
      "sizeBytes": 125
    }
  }
]
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/documents/{docId}/file</code></summary>

Request: `GET /api/v1/portal/students/01a24077-19cc-7042-8222-a71c26689fb1/documents/01a24077-1c2c-71c2-aa16-0dc3d9ba8d3d/file`

Response `200`:

A file: `application/pdf`, 125 bytes, `attachment; filename*=UTF-8''transfer-certificate.pdf`.

</details>

## Attendance

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/attendance/dashboard` | Attendance dashboard for the user's role | Any staff user of the organization |
| `GET` | `/api/v1/attendance/roster` | Students of a section with their marks for a day | Permission `attendance.record.view` |
| `POST` | `/api/v1/attendance/markings` | Mark a section's attendance | Permission `attendance.record.mark` |
| `POST` | `/api/v1/attendance/markings/bulk` | Mark several sections with one status | Permission `attendance.record.mark` |
| `GET` | `/api/v1/attendance/history` | Every version of a student's mark for a day | Permission `attendance.record.view` |
| `GET` | `/api/v1/attendance/daily-summary` | A branch's attendance for a day, per section | Permission `attendance.record.view` |
| `GET` | `/api/v1/attendance/section-report` | A section's attendance over a date range | Permission `attendance.report.view` |
| `GET` | `/api/v1/attendance/reports/{kind}` | A report (daily, monthly register, percentages, class summary, staff, defaulters) as JSON, CSV, Excel or PDF | Permission `attendance.report.view` |
| `GET` | `/api/v1/students/{id}/attendance` | A student's attendance over a date range | Permission `attendance.record.view` |
| `PUT` | `/api/v1/organization/attendance-settings` | Time zone and correction window (older screen) | Permission `attendance.policy.update` |

<details><summary><code>GET /api/v1/attendance/dashboard</code></summary>

Request: `GET /api/v1/attendance/dashboard`

Response `200`:

```json
{
  "enabled": true,
  "today": "2026-12-04",
  "threshold": 75,
  "students": {
    "branches": [
      {
        "branchId": "01a24076-16fd-76e3-8a53-b326ea7002e1",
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
        "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
      "date": "2026-12-01",
      "percentage": 50
    },
    {
      "date": "2026-12-03",
      "percentage": 75
    },
    {
      "date": "2026-12-04",
      "percentage": 100
    }
  ],
  "staff": [
    {
      "branchId": "01a24076-16fd-76e3-8a53-b326ea7002e1",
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
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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

<details><summary><code>GET /api/v1/attendance/roster</code></summary>

Request: `GET /api/v1/attendance/roster?classId=01a24076-1f81-7091-8a31-873a97993eb7&date=2026-12-03`

Response `200`:

```json
{
  "date": "2026-12-03",
  "today": "2026-12-04",
  "period": 0,
  "markingMode": "DAILY",
  "periods": [
    {
      "id": "01a24077-1efb-71e3-9d82-a1e1b79d3c35",
      "number": 1,
      "name": "Period 1 (Assembly)",
      "startsAt": "09:00",
      "endsAt": "09:55"
    },
    {
      "id": "01a24077-1f0c-7540-a223-b0ff28e3d455",
      "number": 2,
      "name": "Period 2",
      "startsAt": "09:50",
      "endsAt": "10:40"
    }
  ],
  "lockDays": 3,
  "locked": false,
  "section": {
    "id": "01a24076-1f81-7091-8a31-873a97993eb7",
    "name": "A",
    "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f"
  },
  "academicYear": {
    "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
    "name": "2026-27"
  },
  "workingDay": true,
  "reason": null,
  "marked": false,
  "lastMarkedBy": null,
  "blocked": null,
  "students": [
    {
      "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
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
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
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
  "classId": "01a24076-1f81-7091-8a31-873a97993eb7",
  "date": "2026-12-03",
  "entries": [
    {
      "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
      "status": "PRESENT"
    },
    {
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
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
  "date": "2026-12-03",
  "classIds": [
    "01a24076-1f93-7081-8678-730b5cb8dd78",
    "01a24076-1fa4-78c3-87be-1e9096a7689a"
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
      "classId": "01a24076-1f93-7081-8678-730b5cb8dd78",
      "section": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "marked": 2
    },
    {
      "classId": "01a24076-1fa4-78c3-87be-1e9096a7689a",
      "section": "Junior (1st Year) › MPC › IIT-JEE Integrated › IIT-1",
      "marked": 0
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/history</code></summary>

Request: `GET /api/v1/attendance/history?studentId=01a24077-1a18-7300-850e-dfc523780dbf&date=2026-12-03`

Response `200`:

```json
{
  "student": {
    "id": "01a24077-1a18-7300-850e-dfc523780dbf",
    "fullName": "Bhavya Sharma",
    "admissionNo": "SVJC/26/0002"
  },
  "date": "2026-12-03",
  "period": 0,
  "versions": [
    {
      "id": "01a24077-2057-7831-a03e-5f1da5f991ed",
      "status": "PRESENT",
      "remark": null,
      "source": "MANUAL",
      "section": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "current": true,
      "reason": null,
      "inTime": null,
      "outTime": null,
      "by": "Jaya Sri K.",
      "at": "2026-12-04T09:51:18.615Z"
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/daily-summary</code></summary>

Request: `GET /api/v1/attendance/daily-summary?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f&date=2026-12-03`

Response `200`:

```json
{
  "date": "2026-12-03",
  "today": "2026-12-04",
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "KPHB Campus"
  },
  "markingMode": "DAILY",
  "periods": 2,
  "academicYear": {
    "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
    "name": "2026-27"
  },
  "workingDay": true,
  "reason": null,
  "sections": [
    {
      "section": {
        "id": "01a24076-1f81-7091-8a31-873a97993eb7",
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
        "id": "01a24076-1f93-7081-8678-730b5cb8dd78",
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

<details><summary><code>GET /api/v1/attendance/section-report</code></summary>

Request: `GET /api/v1/attendance/section-report?classId=01a24076-1f81-7091-8a31-873a97993eb7&from=2026-12-01&to=2026-12-04`

Response `200`:

```json
{
  "section": {
    "id": "01a24076-1f81-7091-8a31-873a97993eb7",
    "name": "Junior (1st Year) › MPC › Regular (IPE) › A"
  },
  "from": "2026-12-01",
  "to": "2026-12-04",
  "threshold": 80,
  "workingDays": 4,
  "markedDays": 2,
  "unmarkedDays": 2,
  "students": [
    {
      "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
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
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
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

<details><summary><code>GET /api/v1/attendance/reports/{kind}</code></summary>

Request: `GET /api/v1/attendance/reports/daily?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f&date=2026-12-03`

Response `200`:

```json
{
  "title": "Daily attendance",
  "subtitle": "KPHB Campus · 3 Dec 2026",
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

<details><summary><code>GET /api/v1/students/{id}/attendance</code></summary>

Request: `GET /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/attendance?from=2026-12-01&to=2026-12-04`

Response `200`:

```json
{
  "from": "2026-12-01",
  "to": "2026-12-04",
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
      "date": "2026-12-04",
      "status": "PRESENT",
      "remark": null,
      "source": "MANUAL",
      "corrected": false,
      "correctionReason": null
    },
    {
      "date": "2026-12-03",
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

## Attendance setup

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/attendance/settings` | Attendance settings (organization or one branch) | Any staff user of the organization |
| `PUT` | `/api/v1/attendance/settings` | Change attendance settings (organization or one branch) | Permission `attendance.policy.update` |
| `GET` | `/api/v1/attendance/periods` | List a branch's periods | Any staff user of the organization |
| `POST` | `/api/v1/attendance/periods` | Add a period | Permission `attendance.calendar.update` |
| `PATCH` | `/api/v1/attendance/periods/{id}` | Edit a period | Permission `attendance.calendar.update` |
| `DELETE` | `/api/v1/attendance/periods/{id}` | Delete a period | Permission `attendance.calendar.update` |
| `GET` | `/api/v1/attendance/calendar` | Working days of a branch over a date range | Any staff user of the organization |
| `PUT` | `/api/v1/attendance/working-days` | Make a day working or off at a branch | Permission `attendance.calendar.update` |
| `DELETE` | `/api/v1/attendance/working-days/{id}` | Remove a working-day exception | Permission `attendance.calendar.update` |
| `GET` | `/api/v1/attendance/shifts` | List a branch's shifts | Any staff user of the organization |
| `POST` | `/api/v1/attendance/shifts` | Add a shift | Permission `attendance.calendar.update` |
| `PATCH` | `/api/v1/attendance/shifts/{id}` | Edit a shift | Permission `attendance.calendar.update` |
| `DELETE` | `/api/v1/attendance/shifts/{id}` | Delete a shift | Permission `attendance.calendar.update` |

<details><summary><code>GET /api/v1/attendance/settings</code></summary>

Request: `GET /api/v1/attendance/settings`

Response `200`:

```json
{
  "branchId": null,
  "today": "2026-12-04",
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

<details><summary><code>GET /api/v1/attendance/periods</code></summary>

Request: `GET /api/v1/attendance/periods?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
[
  {
    "id": "01a24077-1efb-71e3-9d82-a1e1b79d3c35",
    "number": 1,
    "name": "Period 1 (Assembly)",
    "startsAt": "09:00",
    "endsAt": "09:55"
  },
  {
    "id": "01a24077-1f0c-7540-a223-b0ff28e3d455",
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
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "number": 1,
  "name": "Period 1",
  "startsAt": "09:00",
  "endsAt": "09:50"
}
```

Response `201`:

```json
{
  "id": "01a24077-1efb-71e3-9d82-a1e1b79d3c35",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "number": 1,
  "name": "Period 1",
  "startsAt": "09:00",
  "endsAt": "09:50",
  "createdAt": "2026-12-04T09:51:18.268Z",
  "updatedAt": "2026-12-04T09:51:18.268Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/attendance/periods/{id}</code></summary>

Request: `PATCH /api/v1/attendance/periods/01a24077-1efb-71e3-9d82-a1e1b79d3c35`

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
  "id": "01a24077-1efb-71e3-9d82-a1e1b79d3c35",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "number": 1,
  "name": "Period 1 (Assembly)",
  "startsAt": "09:00",
  "endsAt": "09:55",
  "createdAt": "2026-12-04T09:51:18.268Z",
  "updatedAt": "2026-12-04T09:51:18.314Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/periods/{id}</code></summary>

Request: `DELETE /api/v1/attendance/periods/01a24077-1f1e-7e81-abb6-93432c2bcb2e`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/attendance/calendar</code></summary>

Request: `GET /api/v1/attendance/calendar?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f&from=2026-12-01&to=2026-12-31`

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
      "id": "01a24077-1f4e-7951-ad46-9ba37511acf2",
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
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "date": "2026-12-27",
  "working": true,
  "note": "Make-up day for the rain"
}
```

Response `200`:

```json
{
  "id": "01a24077-1f4e-7951-ad46-9ba37511acf2",
  "date": "2026-12-27",
  "working": true,
  "note": "Make-up day for the rain"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/working-days/{id}</code></summary>

Request: `DELETE /api/v1/attendance/working-days/01a24077-1f5c-7eb0-b439-c978d75115e6`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/attendance/shifts</code></summary>

Request: `GET /api/v1/attendance/shifts?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
[
  {
    "id": "01a24077-1f93-75c2-99ed-eab530366cd1",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
    "createdAt": "2026-12-04T09:51:18.419Z",
    "updatedAt": "2026-12-04T09:51:18.475Z"
  },
  {
    "id": "01a24077-1fb9-7c62-948a-e52a4c035d7b",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
    "createdAt": "2026-12-04T09:51:18.457Z",
    "updatedAt": "2026-12-04T09:51:18.457Z"
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/shifts</code></summary>

Request: `POST /api/v1/attendance/shifts`

```json
{
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "id": "01a24077-1f93-75c2-99ed-eab530366cd1",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "createdAt": "2026-12-04T09:51:18.419Z",
  "updatedAt": "2026-12-04T09:51:18.419Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/attendance/shifts/{id}</code></summary>

Request: `PATCH /api/v1/attendance/shifts/01a24077-1f93-75c2-99ed-eab530366cd1`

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
  "id": "01a24077-1f93-75c2-99ed-eab530366cd1",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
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
  "createdAt": "2026-12-04T09:51:18.419Z",
  "updatedAt": "2026-12-04T09:51:18.475Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/shifts/{id}</code></summary>

Request: `DELETE /api/v1/attendance/shifts/01a24077-1fe1-73f1-8fdc-83f5f0ef8de1`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

## Attendance: staff and leave

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/attendance/staff/me` | My own attendance (staff) | Permission `attendance.staff.self` |
| `POST` | `/api/v1/attendance/staff/check-in` | Check in (staff) | Permission `attendance.staff.self` |
| `POST` | `/api/v1/attendance/staff/check-out` | Check out (staff) | Permission `attendance.staff.self` |
| `GET` | `/api/v1/attendance/staff` | Staff register of a branch for a day | Permission `attendance.staff.view` |
| `POST` | `/api/v1/attendance/staff/markings` | Mark staff attendance | Permission `attendance.staff.mark` |
| `GET` | `/api/v1/attendance/leave-requests` | List leave requests | Any staff user of the organization |
| `POST` | `/api/v1/attendance/leave-requests` | Request leave (staff, or for a student) | Permission `attendance.leave.request` |
| `POST` | `/api/v1/attendance/leave-requests/{id}/approve` | Approve a leave request | Permission `attendance.leave.approve` |
| `POST` | `/api/v1/attendance/leave-requests/{id}/reject` | Reject a leave request | Permission `attendance.leave.approve` |
| `POST` | `/api/v1/attendance/leave-requests/{id}/cancel` | Cancel your own leave request | Any staff user of the organization |

<details><summary><code>GET /api/v1/attendance/staff/me</code></summary>

Request: `GET /api/v1/attendance/staff/me`

Response `200`:

```json
{
  "today": "2026-12-04",
  "branches": [
    {
      "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "name": "KPHB Campus"
    }
  ],
  "record": {
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "status": "HALF_DAY",
    "checkIn": "2026-12-04T09:51:18.843Z",
    "checkOut": "2026-12-04T09:51:18.861Z",
    "remark": "Arrived 396 min late; Left 99 min early; Worked 0 min",
    "source": "MANUAL"
  }
}
```

</details>

<details><summary><code>POST /api/v1/attendance/staff/check-in</code></summary>

Request: `POST /api/v1/attendance/staff/check-in`

```json
{
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f"
}
```

Response `200`:

```json
{
  "status": "HALF_DAY",
  "checkIn": "2026-12-04T09:51:18.843Z",
  "note": "Arrived 396 min late"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/staff/check-out</code></summary>

Request: `POST /api/v1/attendance/staff/check-out`

Response `200`:

```json
{
  "status": "HALF_DAY",
  "checkIn": "2026-12-04T09:51:18.843Z",
  "checkOut": "2026-12-04T09:51:18.861Z",
  "note": "Arrived 396 min late; Left 99 min early; Worked 0 min"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/staff</code></summary>

Request: `GET /api/v1/attendance/staff?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f&date=2026-12-03`

Response `200`:

```json
{
  "date": "2026-12-03",
  "today": "2026-12-04",
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "KPHB Campus"
  },
  "workingDay": true,
  "reason": null,
  "locked": false,
  "staff": [
    {
      "userId": "01a24076-21e6-76c2-a06d-434b3531f10c",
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
      "userId": "01a24076-22a7-7591-b11f-5b1916029888",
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
      "userId": "01a24076-2183-75f2-8d09-eac6592962af",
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

<details><summary><code>POST /api/v1/attendance/staff/markings</code></summary>

Request: `POST /api/v1/attendance/staff/markings`

```json
{
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "date": "2026-12-03",
  "entries": [
    {
      "userId": "01a24076-21e6-76c2-a06d-434b3531f10c",
      "status": "PRESENT",
      "checkIn": "08:50",
      "checkOut": "17:05"
    },
    {
      "userId": "01a24076-22a7-7591-b11f-5b1916029888",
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

<details><summary><code>GET /api/v1/attendance/leave-requests</code></summary>

Request: `GET /api/v1/attendance/leave-requests?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
[
  {
    "id": "01a24077-21b7-7133-b717-5a7124366033",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a24076-21e6-76c2-a06d-434b3531f10c",
    "personName": "Jaya Sri K.",
    "fromDate": "2026-12-21",
    "toDate": "2026-12-22",
    "halfDay": false,
    "reason": "Sister’s wedding",
    "status": "APPROVED",
    "requestedByName": "Jaya Sri K.",
    "decidedByName": "Ravi Kumar",
    "decidedAt": "2026-12-04T09:51:19.025Z",
    "decisionNote": "Approved. Arrange a substitute.",
    "createdAt": "2026-12-04T09:51:18.968Z",
    "canDecide": false,
    "canCancel": false
  },
  {
    "id": "01a24077-21cf-7a20-8e56-4de6d0c8b2ca",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "person": "STUDENT",
    "studentId": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
    "userId": null,
    "personName": "Charan Naidu",
    "fromDate": "2026-12-15",
    "toDate": "2026-12-15",
    "halfDay": true,
    "reason": "Doctor’s appointment",
    "status": "REJECTED",
    "requestedByName": "Lakshmi Prasad",
    "decidedByName": "Ravi Kumar",
    "decidedAt": "2026-12-04T09:51:19.034Z",
    "decisionNote": "Exam that day",
    "createdAt": "2026-12-04T09:51:18.991Z",
    "canDecide": false,
    "canCancel": false
  },
  {
    "id": "01a24077-21e4-7ad0-9220-a96d2a9188b5",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a24076-21e6-76c2-a06d-434b3531f10c",
    "personName": "Jaya Sri K.",
    "fromDate": "2026-12-29",
    "toDate": "2026-12-29",
    "halfDay": false,
    "reason": "Personal",
    "status": "CANCELLED",
    "requestedByName": "Jaya Sri K.",
    "decidedByName": null,
    "decidedAt": null,
    "decisionNote": null,
    "createdAt": "2026-12-04T09:51:19.012Z",
    "canDecide": false,
    "canCancel": false
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests</code></summary>

Request: `POST /api/v1/attendance/leave-requests`

```json
{
  "person": "STAFF",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "fromDate": "2026-12-21",
  "toDate": "2026-12-22",
  "reason": "Sister’s wedding"
}
```

Response `201`:

```json
{
  "id": "01a24077-21b7-7133-b717-5a7124366033",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a24076-21e6-76c2-a06d-434b3531f10c",
  "personName": "Jaya Sri K.",
  "fromDate": "2026-12-21",
  "toDate": "2026-12-22",
  "halfDay": false,
  "reason": "Sister’s wedding",
  "status": "PENDING",
  "requestedByName": "Jaya Sri K.",
  "decidedByName": null,
  "decidedAt": null,
  "decisionNote": null,
  "createdAt": "2026-12-04T09:51:18.968Z"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/approve</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a24077-21b7-7133-b717-5a7124366033/approve`

```json
{
  "note": "Approved. Arrange a substitute."
}
```

Response `200`:

```json
{
  "id": "01a24077-21b7-7133-b717-5a7124366033",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a24076-21e6-76c2-a06d-434b3531f10c",
  "personName": "Jaya Sri K.",
  "fromDate": "2026-12-21",
  "toDate": "2026-12-22",
  "halfDay": false,
  "reason": "Sister’s wedding",
  "status": "APPROVED",
  "requestedByName": "Jaya Sri K.",
  "decidedByName": "Ravi Kumar",
  "decidedAt": "2026-12-04T09:51:19.025Z",
  "decisionNote": "Approved. Arrange a substitute.",
  "createdAt": "2026-12-04T09:51:18.968Z",
  "daysMarked": 0
}
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/reject</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a24077-21cf-7a20-8e56-4de6d0c8b2ca/reject`

```json
{
  "note": "Exam that day"
}
```

Response `200`:

```json
{
  "id": "01a24077-21cf-7a20-8e56-4de6d0c8b2ca",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "person": "STUDENT",
  "studentId": "01a24077-1a50-7ac1-9b8c-7d97020e4422",
  "userId": null,
  "personName": "Charan Naidu",
  "fromDate": "2026-12-15",
  "toDate": "2026-12-15",
  "halfDay": true,
  "reason": "Doctor’s appointment",
  "status": "REJECTED",
  "requestedByName": "Lakshmi Prasad",
  "decidedByName": "Ravi Kumar",
  "decidedAt": "2026-12-04T09:51:19.034Z",
  "decisionNote": "Exam that day",
  "createdAt": "2026-12-04T09:51:18.991Z"
}
```

</details>

<details><summary><code>POST /api/v1/attendance/leave-requests/{id}/cancel</code></summary>

Request: `POST /api/v1/attendance/leave-requests/01a24077-21e4-7ad0-9220-a96d2a9188b5/cancel`

Response `200`:

```json
{
  "id": "01a24077-21e4-7ad0-9220-a96d2a9188b5",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "person": "STAFF",
  "studentId": null,
  "userId": "01a24076-21e6-76c2-a06d-434b3531f10c",
  "personName": "Jaya Sri K.",
  "fromDate": "2026-12-29",
  "toDate": "2026-12-29",
  "halfDay": false,
  "reason": "Personal",
  "status": "CANCELLED",
  "requestedByName": "Jaya Sri K.",
  "decidedByName": null,
  "decidedAt": null,
  "decisionNote": null,
  "createdAt": "2026-12-04T09:51:19.012Z"
}
```

</details>

## Attendance: devices, imports, alerts

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/attendance/devices` | List biometric devices | Permission `attendance.device.view` |
| `POST` | `/api/v1/attendance/devices` | Register a biometric device (its key is shown once) | Permission `attendance.device.create` |
| `PATCH` | `/api/v1/attendance/devices/{id}` | Edit a device | Permission `attendance.device.update` |
| `DELETE` | `/api/v1/attendance/devices/{id}` | Delete a device | Permission `attendance.device.delete` |
| `POST` | `/api/v1/attendance/devices/{id}/new-key` | Issue a new device key (the old one stops) | Permission `attendance.device.update` |
| `GET` | `/api/v1/attendance/device-users` | List device user ids mapped to people | Permission `attendance.device.view` |
| `POST` | `/api/v1/attendance/device-users` | Map a device user id to a student or staff member | Permission `attendance.device.update` |
| `DELETE` | `/api/v1/attendance/device-users/{id}` | Remove a mapping | Permission `attendance.device.update` |
| `GET` | `/api/v1/attendance/punches` | List punches (e.g. the unmapped ones) | Permission `attendance.device.view` |
| `POST` | `/api/v1/attendance/imports` | Import attendance from a CSV (check first with dryRun) | Permission `attendance.record.import` |
| `GET` | `/api/v1/attendance/imports` | List attendance imports (ATT-0001 …) | Permission `attendance.record.import` |
| `GET` | `/api/v1/attendance/imports/{id}` | One attendance import with its excluded rows | Permission `attendance.record.import` |
| `GET` | `/api/v1/attendance/alerts` | Low-attendance alerts | Permission `attendance.alert.view` |
| `POST` | `/api/v1/attendance/alerts/run` | Check attendance and raise alerts now | Permission `attendance.alert.update` |

<details><summary><code>GET /api/v1/attendance/devices</code></summary>

Request: `GET /api/v1/attendance/devices`

Response `200`:

```json
[
  {
    "id": "01a24077-2219-7103-8051-7bdc4f056744",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "Main gate (left)",
    "serialNo": "ZK-KPHB-001",
    "kind": "FINGERPRINT",
    "protocol": "JSON",
    "isActive": true,
    "lastSeenAt": null,
    "createdAt": "2026-12-04T09:51:19.065Z",
    "updatedAt": "2026-12-04T09:51:19.089Z",
    "online": false
  },
  {
    "id": "01a24077-2229-77f0-ae45-98329f52145f",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16fd-76e3-8a53-b326ea7002e1",
    "name": "Staff room",
    "serialNo": "ESSL-AMP-1",
    "kind": "FACE",
    "protocol": "ICLOCK",
    "isActive": true,
    "lastSeenAt": null,
    "createdAt": "2026-12-04T09:51:19.081Z",
    "updatedAt": "2026-12-04T09:51:19.081Z",
    "online": false
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/devices</code></summary>

Request: `POST /api/v1/attendance/devices`

```json
{
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "name": "Main gate",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT"
}
```

Response `201`:

```json
{
  "id": "01a24077-2219-7103-8051-7bdc4f056744",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "name": "Main gate",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT",
  "protocol": "JSON",
  "isActive": true,
  "lastSeenAt": null,
  "createdAt": "2026-12-04T09:51:19.065Z",
  "updatedAt": "2026-12-04T09:51:19.065Z",
  "deviceKey": "01a24077-2219-7103-8051-7bdc4f056744.v28CcD0CG7p8Xk72T3Ap-HotSz_3iGV4"
}
```

</details>

<details><summary><code>PATCH /api/v1/attendance/devices/{id}</code></summary>

Request: `PATCH /api/v1/attendance/devices/01a24077-2219-7103-8051-7bdc4f056744`

```json
{
  "name": "Main gate (left)"
}
```

Response `200`:

```json
{
  "id": "01a24077-2219-7103-8051-7bdc4f056744",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "name": "Main gate (left)",
  "serialNo": "ZK-KPHB-001",
  "kind": "FINGERPRINT",
  "protocol": "JSON",
  "isActive": true,
  "lastSeenAt": null,
  "createdAt": "2026-12-04T09:51:19.065Z",
  "updatedAt": "2026-12-04T09:51:19.089Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/devices/{id}</code></summary>

Request: `DELETE /api/v1/attendance/devices/01a24077-231e-7282-b31e-8f8fc00f3588`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/attendance/devices/{id}/new-key</code></summary>

Request: `POST /api/v1/attendance/devices/01a24077-2219-7103-8051-7bdc4f056744/new-key`

Response `200`:

```json
{
  "id": "01a24077-2219-7103-8051-7bdc4f056744",
  "deviceKey": "01a24077-2219-7103-8051-7bdc4f056744.wxCcr54hoDebUtiI3Jcqx5P_DM1I2ID3"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/device-users</code></summary>

Request: `GET /api/v1/attendance/device-users?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
[
  {
    "id": "01a24077-2267-7de2-a971-380cd61d9491",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "deviceUserId": "1001",
    "person": "STUDENT",
    "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
    "userId": null,
    "personName": "Aarav Reddy",
    "createdAt": "2026-12-04T09:51:19.143Z"
  },
  {
    "id": "01a24077-2296-7263-b426-a9ba271c180f",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "deviceUserId": "9001",
    "person": "STAFF",
    "studentId": null,
    "userId": "01a24076-21e6-76c2-a06d-434b3531f10c",
    "personName": "Jaya Sri K.",
    "createdAt": "2026-12-04T09:51:19.190Z"
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/device-users</code></summary>

Request: `POST /api/v1/attendance/device-users`

```json
{
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "deviceUserId": "1001",
  "person": "STUDENT",
  "studentId": "01a24077-19cc-7042-8222-a71c26689fb1"
}
```

Response `201`:

```json
{
  "id": "01a24077-2267-7de2-a971-380cd61d9491",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "deviceUserId": "1001",
  "person": "STUDENT",
  "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
  "userId": null,
  "personName": "Aarav Reddy",
  "createdAt": "2026-12-04T09:51:19.143Z",
  "punchesProcessed": 1
}
```

</details>

<details><summary><code>DELETE /api/v1/attendance/device-users/{id}</code></summary>

Request: `DELETE /api/v1/attendance/device-users/01a24077-2296-7263-b426-a9ba271c180f`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/attendance/punches</code></summary>

Request: `GET /api/v1/attendance/punches?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f&state=UNMAPPED`

Response `200`:

```json
[
  {
    "id": "01a24077-2245-7ea1-8f21-02570fa99a53",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "deviceId": "01a24077-2219-7103-8051-7bdc4f056744",
    "deviceUserId": "1002",
    "punchedAt": "2026-12-04T03:52:00.000Z",
    "receivedAt": "2026-12-04T09:51:19.109Z",
    "state": "UNMAPPED",
    "note": null,
    "deviceName": "Main gate (left)"
  },
  {
    "id": "01a24077-2245-7ea1-8f21-024c33b9defe",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "deviceId": "01a24077-2219-7103-8051-7bdc4f056744",
    "deviceUserId": "1001",
    "punchedAt": "2026-12-04T03:34:00.000Z",
    "receivedAt": "2026-12-04T09:51:19.109Z",
    "state": "UNMAPPED",
    "note": null,
    "deviceName": "Main gate (left)"
  }
]
```

</details>

<details><summary><code>POST /api/v1/attendance/imports</code></summary>

Request: `POST /api/v1/attendance/imports`

```json
{
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "fileName": "register.csv",
  "dryRun": false,
  "rows": [
    {
      "admissionNo": "SVJC/26/0001",
      "date": "2026-12-01",
      "status": "P"
    },
    {
      "admissionNo": "SVJC/26/0002",
      "date": "2026-12-01",
      "status": "A"
    },
    {
      "admissionNo": "NOPE-1",
      "date": "2026-12-01",
      "status": "P"
    }
  ]
}
```

Response `200`:

```json
{
  "dryRun": false,
  "id": "01a24077-239d-70c0-85ef-7ee56d124e4c",
  "code": "ATT-0001",
  "total": 3,
  "saved": 2,
  "excluded": [
    {
      "row": 4,
      "admissionNo": "NOPE-1",
      "date": "2026-12-01",
      "problem": "No student with this admission number at this branch"
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/attendance/imports</code></summary>

Request: `GET /api/v1/attendance/imports?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
[
  {
    "id": "01a24077-239d-70c0-85ef-7ee56d124e4c",
    "code": "ATT-0001",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "fileName": "register.csv",
    "rowsTotal": 3,
    "rowsSaved": 2,
    "excludedCount": 1,
    "createdByName": "Lakshmi Prasad",
    "createdAt": "2026-12-04T09:51:19.453Z"
  }
]
```

</details>

<details><summary><code>GET /api/v1/attendance/imports/{id}</code></summary>

Request: `GET /api/v1/attendance/imports/01a24077-239d-70c0-85ef-7ee56d124e4c`

Response `200`:

```json
{
  "id": "01a24077-239d-70c0-85ef-7ee56d124e4c",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "number": 1,
  "fileName": "register.csv",
  "rowsTotal": 3,
  "rowsSaved": 2,
  "excluded": [
    {
      "row": 4,
      "date": "2026-12-01",
      "problem": "No student with this admission number at this branch",
      "admissionNo": "NOPE-1"
    }
  ],
  "createdBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
  "createdByName": "Lakshmi Prasad",
  "createdAt": "2026-12-04T09:51:19.453Z",
  "code": "ATT-0001"
}
```

</details>

<details><summary><code>GET /api/v1/attendance/alerts</code></summary>

Request: `GET /api/v1/attendance/alerts?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
[]
```

</details>

<details><summary><code>POST /api/v1/attendance/alerts/run</code></summary>

Request: `POST /api/v1/attendance/alerts/run?branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
{
  "alerts": 0
}
```

</details>

## Attendance: device API

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `POST` | `/api/v1/attendance/device-api/punches` | Biometric device (JSON): send punches | Anyone (no login) |
| `GET` | `/iclock/cdata` | Biometric device (ZKTeco / eSSL iclock): handshake | Anyone (no login) |
| `POST` | `/iclock/cdata` | Biometric device (iclock): upload attendance logs | Anyone (no login) |
| `GET` | `/iclock/getrequest` | Biometric device (iclock): ask for commands | Anyone (no login) |
| `POST` | `/iclock/devicecmd` | Biometric device (iclock): report a command's result | Anyone (no login) |

<details><summary><code>POST /api/v1/attendance/device-api/punches</code></summary>

Request: `POST /api/v1/attendance/device-api/punches`

```json
{
  "punches": [
    {
      "deviceUserId": "1001",
      "punchedAt": "2026-12-04T09:04:00+05:30"
    },
    {
      "deviceUserId": "1002",
      "punchedAt": "2026-12-04T09:22:00+05:30"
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
77	2026-12-03 09:03:00	0	1	0	0
77	2026-12-03 17:10:00	1	1	0	0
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

## Evaluation

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/exam-types` | List exam types | Permission `evaluation.exam.view` |
| `POST` | `/api/v1/exam-types` | Create an exam type | Permission `evaluation.settings.update` |
| `PATCH` | `/api/v1/exam-types/{id}` | Edit an exam type | Permission `evaluation.settings.update` |
| `DELETE` | `/api/v1/exam-types/{id}` | Delete an exam type | Permission `evaluation.settings.update` |
| `GET` | `/api/v1/exams` | List exams | Permission `evaluation.exam.view` |
| `POST` | `/api/v1/exams` | Create an exam | Permission `evaluation.exam.create` |
| `GET` | `/api/v1/exams/subject-options` | Subjects offered for a new exam | Permission `evaluation.exam.create` |
| `GET` | `/api/v1/exams/{id}` | Get an exam with its subjects and sections | Permission `evaluation.exam.view` |
| `PATCH` | `/api/v1/exams/{id}` | Edit an exam | Permission `evaluation.exam.update` |
| `DELETE` | `/api/v1/exams/{id}` | Delete an exam | Permission `evaluation.exam.delete` |
| `POST` | `/api/v1/exams/{id}/lock` | Lock an exam (results go to the portal) | Permission `evaluation.exam.update` |
| `POST` | `/api/v1/exams/{id}/unlock` | Unlock an exam | Permission `evaluation.exam.update` |
| `GET` | `/api/v1/exams/{id}/marks` | Marks sheet of a section | Permission `evaluation.marks.view` |
| `PUT` | `/api/v1/exams/{id}/marks` | Save marks of a section | Permission `evaluation.marks.enter` |
| `POST` | `/api/v1/exams/{id}/marks/upload` | Upload marks from a CSV (check first with dryRun) | Permission `evaluation.marks.import` |
| `GET` | `/api/v1/exams/{id}/results` | Results with totals, grades and ranks | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/exams/{id}/uploads` | List an exam's marks uploads | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/marks-uploads/{id}` | One marks upload (MKS-0001 …) with its excluded rows | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/grading-schemes` | List grading schemes | Permission `evaluation.exam.view` |
| `POST` | `/api/v1/grading-schemes` | Create a grading scheme | Permission `evaluation.settings.update` |
| `PATCH` | `/api/v1/grading-schemes/{id}` | Edit a grading scheme | Permission `evaluation.settings.update` |
| `DELETE` | `/api/v1/grading-schemes/{id}` | Delete a grading scheme | Permission `evaluation.settings.update` |
| `GET` | `/api/v1/report-card-settings` | Report card settings | Permission `evaluation.exam.view` |
| `PUT` | `/api/v1/report-card-settings` | Change report card settings | Permission `evaluation.settings.update` |
| `GET` | `/api/v1/report-card-settings/logo` | The report card logo (image) | Permission `evaluation.exam.view` |
| `PUT` | `/api/v1/report-card-settings/logo` | Upload the report card logo | Permission `evaluation.settings.update` |
| `DELETE` | `/api/v1/report-card-settings/logo` | Remove the report card logo | Permission `evaluation.settings.update` |
| `GET` | `/api/v1/exams/{id}/report-cards` | Report cards in one PDF (section or branch) | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/exams/{id}/report-cards/{studentId}` | One student's report card (PDF) | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/exams/{id}/overview` | Overview of an exam (toppers, weak subjects, grade spread) | Permission `evaluation.marks.view` |
| `GET` | `/api/v1/exam-overview` | Overview of a year's exams | Permission `evaluation.marks.view` |

<details><summary><code>GET /api/v1/exam-types</code></summary>

Request: `GET /api/v1/exam-types`

Response `200`:

```json
[
  {
    "id": "01a24077-252c-72f3-9012-a6262f8d21d3",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Unit test",
    "code": "UT",
    "description": "Monthly unit test",
    "isActive": true,
    "sortOrder": 1,
    "createdAt": "2026-12-04T09:51:19.852Z",
    "updatedAt": "2026-12-04T09:51:19.852Z",
    "examCount": 0
  },
  {
    "id": "01a24077-2536-7e22-800e-ffbe5c6dc3dd",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "name": "Quarterly",
    "code": "QTR",
    "description": "Quarterly examination (all subjects)",
    "isActive": true,
    "sortOrder": 2,
    "createdAt": "2026-12-04T09:51:19.862Z",
    "updatedAt": "2026-12-04T09:51:19.879Z",
    "examCount": 0
  }
]
```

</details>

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
  "id": "01a24077-252c-72f3-9012-a6262f8d21d3",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Unit test",
  "code": "UT",
  "description": "Monthly unit test",
  "isActive": true,
  "sortOrder": 1,
  "createdAt": "2026-12-04T09:51:19.852Z",
  "updatedAt": "2026-12-04T09:51:19.852Z"
}
```

</details>

<details><summary><code>PATCH /api/v1/exam-types/{id}</code></summary>

Request: `PATCH /api/v1/exam-types/01a24077-2536-7e22-800e-ffbe5c6dc3dd`

```json
{
  "description": "Quarterly examination (all subjects)"
}
```

Response `200`:

```json
{
  "id": "01a24077-2536-7e22-800e-ffbe5c6dc3dd",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "name": "Quarterly",
  "code": "QTR",
  "description": "Quarterly examination (all subjects)",
  "isActive": true,
  "sortOrder": 2,
  "createdAt": "2026-12-04T09:51:19.862Z",
  "updatedAt": "2026-12-04T09:51:19.879Z"
}
```

</details>

<details><summary><code>DELETE /api/v1/exam-types/{id}</code></summary>

Request: `DELETE /api/v1/exam-types/01a24077-253e-7d92-9cc0-a33139567c6e`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>GET /api/v1/exams</code></summary>

Request: `GET /api/v1/exams?academicYearId=01a24076-1e86-7430-8166-a1a10e93fd15`

Response `200`:

```json
[
  {
    "id": "01a24077-2647-7c43-becf-787d2c415405",
    "name": "Unit test 3 (November 2026)",
    "examType": {
      "name": "Unit test",
      "code": "UT"
    },
    "academicYear": {
      "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
      "name": "2026-27"
    },
    "appliesTo": {
      "classId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
      "label": "Junior (1st Year) › MPC › Regular (IPE)"
    },
    "branch": {
      "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "name": "KPHB Campus"
    },
    "startsOn": "2026-11-16",
    "endsOn": "2026-11-19",
    "status": "OPEN",
    "subjectCount": 4,
    "marksEntered": 0
  }
]
```

</details>

<details><summary><code>POST /api/v1/exams</code></summary>

Request: `POST /api/v1/exams`

```json
{
  "examTypeId": "01a24077-252c-72f3-9012-a6262f8d21d3",
  "academicYearId": "01a24076-1e86-7430-8166-a1a10e93fd15",
  "name": "Unit test 3 (November)",
  "classId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "startsOn": "2026-11-16",
  "endsOn": "2026-11-19",
  "gradingSchemeId": "01a24077-2561-7651-8062-f9b210271e23",
  "subjects": [
    {
      "subjectId": "01a24076-2015-73d0-84c5-e09509f51fda",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapterIds": [
        "01a24076-205d-7262-b3bc-6010bcddb66b",
        "01a24076-205d-7262-b3bc-6002bb077126"
      ]
    },
    {
      "subjectId": "01a24076-2022-7b22-a493-b0943e2ccb40",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17"
    },
    {
      "subjectId": "01a24076-202a-7541-8823-a2cf608e3000",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-18"
    },
    {
      "subjectId": "01a24076-2030-74c2-916e-ce3732978cc7",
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
  "id": "01a24077-2647-7c43-becf-787d2c415405",
  "name": "Unit test 3 (November)",
  "sections": 2
}
```

</details>

<details><summary><code>GET /api/v1/exams/subject-options</code></summary>

Request: `GET /api/v1/exams/subject-options?classId=01a24076-1ef4-7730-b2d7-da87d9d7bd18&branchId=01a24076-16f9-72f1-bee0-94ad6cd2ed3f`

Response `200`:

```json
{
  "appliesTo": {
    "classId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
    "label": "Junior (1st Year) › MPC › Regular (IPE)"
  },
  "sections": 2,
  "sectionsWithoutSubjects": 0,
  "subjects": [
    {
      "id": "01a24076-202a-7541-8823-a2cf608e3000",
      "code": "CHE",
      "name": "Chemistry",
      "chapters": [],
      "sections": 2,
      "attachedTo": [
        "Junior (1st Year) › MPC › Regular (IPE)"
      ]
    },
    {
      "id": "01a24076-2030-74c2-916e-ce3732978cc7",
      "code": "ENG",
      "name": "English (Paper I)",
      "chapters": [],
      "sections": 2,
      "attachedTo": [
        "Junior (1st Year) › MPC › Regular (IPE)"
      ]
    },
    {
      "id": "01a24076-2015-73d0-84c5-e09509f51fda",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "chapters": [
        {
          "id": "01a24076-205d-7262-b3bc-6010bcddb66b",
          "name": "Matrices"
        },
        {
          "id": "01a24076-205d-7262-b3bc-6002bb077126",
          "name": "Mathematical Induction"
        },
        {
          "id": "01a24076-205d-7262-b3bc-5ffcf26372e4",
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
      "id": "01a24076-2036-7673-8438-188352780a44",
      "code": "BOT",
      "name": "Botany",
      "chapters": []
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}</code></summary>

Request: `GET /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405`

Response `200`:

```json
{
  "id": "01a24077-2647-7c43-becf-787d2c415405",
  "name": "Unit test 3 (November 2026)",
  "examType": {
    "id": "01a24077-252c-72f3-9012-a6262f8d21d3",
    "name": "Unit test",
    "code": "UT"
  },
  "academicYear": {
    "id": "01a24076-1e86-7430-8166-a1a10e93fd15",
    "name": "2026-27"
  },
  "appliesTo": {
    "classId": "01a24076-1ef4-7730-b2d7-da87d9d7bd18",
    "label": "Junior (1st Year) › MPC › Regular (IPE)"
  },
  "branch": {
    "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
    "name": "KPHB Campus"
  },
  "startsOn": "2026-11-16",
  "endsOn": "2026-11-19",
  "status": "OPEN",
  "gradingScheme": {
    "id": "01a24077-2561-7651-8062-f9b210271e23",
    "name": "Board grades (2026)",
    "own": true
  },
  "subjects": [
    {
      "examSubjectId": "01a24077-2647-7c43-becf-788b3e457a87",
      "subjectId": "01a24076-2015-73d0-84c5-e09509f51fda",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a24076-205d-7262-b3bc-6010bcddb66b",
          "name": "Matrices"
        },
        {
          "id": "01a24076-205d-7262-b3bc-6002bb077126",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a24077-2647-7c43-becf-78914937209d",
      "subjectId": "01a24076-2022-7b22-a493-b0943e2ccb40",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a24077-2647-7c43-becf-78aca7c7a589",
      "subjectId": "01a24076-202a-7541-8823-a2cf608e3000",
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
      "id": "01a24076-1f81-7091-8a31-873a97993eb7",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "branchName": "KPHB Campus",
      "subjectIds": [
        "01a24076-2015-73d0-84c5-e09509f51fda",
        "01a24076-2022-7b22-a493-b0943e2ccb40",
        "01a24076-202a-7541-8823-a2cf608e3000",
        "01a24076-2030-74c2-916e-ce3732978cc7"
      ],
      "students": 2,
      "marksExpected": 8,
      "marksEntered": 0,
      "canEnter": true
    },
    {
      "id": "01a24076-1f93-7081-8678-730b5cb8dd78",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "branchName": "KPHB Campus",
      "subjectIds": [
        "01a24076-2015-73d0-84c5-e09509f51fda",
        "01a24076-2022-7b22-a493-b0943e2ccb40",
        "01a24076-202a-7541-8823-a2cf608e3000",
        "01a24076-2030-74c2-916e-ce3732978cc7"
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

Request: `PATCH /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405`

```json
{
  "name": "Unit test 3 (November 2026)"
}
```

Response `200`:

```json
{
  "id": "01a24077-2647-7c43-becf-787d2c415405",
  "updated": true
}
```

</details>

<details><summary><code>DELETE /api/v1/exams/{id}</code></summary>

Request: `DELETE /api/v1/exams/01a24077-2890-7541-84ef-56e782ae89de`

Response `200`:

```json
{
  "deleted": true
}
```

</details>

<details><summary><code>POST /api/v1/exams/{id}/lock</code></summary>

Request: `POST /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/lock`

Response `200`:

```json
{
  "id": "01a24077-2647-7c43-becf-787d2c415405",
  "status": "LOCKED"
}
```

</details>

<details><summary><code>POST /api/v1/exams/{id}/unlock</code></summary>

Request: `POST /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/unlock`

Response `200`:

```json
{
  "id": "01a24077-2647-7c43-becf-787d2c415405",
  "status": "OPEN"
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/marks</code></summary>

Request: `GET /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/marks?sectionId=01a24076-1f81-7091-8a31-873a97993eb7`

Response `200`:

```json
{
  "exam": {
    "id": "01a24077-2647-7c43-becf-787d2c415405",
    "name": "Unit test 3 (November 2026)",
    "status": "OPEN"
  },
  "section": {
    "id": "01a24076-1f81-7091-8a31-873a97993eb7",
    "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
    "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f"
  },
  "subjects": [
    {
      "examSubjectId": "01a24077-2647-7c43-becf-788b3e457a87",
      "subjectId": "01a24076-2015-73d0-84c5-e09509f51fda",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a24076-205d-7262-b3bc-6010bcddb66b",
          "name": "Matrices"
        },
        {
          "id": "01a24076-205d-7262-b3bc-6002bb077126",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a24077-2647-7c43-becf-78914937209d",
      "subjectId": "01a24076-2022-7b22-a493-b0943e2ccb40",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a24077-2647-7c43-becf-78aca7c7a589",
      "subjectId": "01a24076-202a-7541-8823-a2cf608e3000",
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
      "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "rollNo": null,
      "marks": {}
    },
    {
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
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

Request: `PUT /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/marks`

```json
{
  "sectionId": "01a24076-1f81-7091-8a31-873a97993eb7",
  "entries": [
    {
      "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
      "subjectId": "01a24076-2015-73d0-84c5-e09509f51fda",
      "status": "PRESENT",
      "marks": 38
    },
    {
      "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
      "subjectId": "01a24076-2022-7b22-a493-b0943e2ccb40",
      "status": "PRESENT",
      "marks": 44
    },
    {
      "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
      "subjectId": "01a24076-202a-7541-8823-a2cf608e3000",
      "status": "PRESENT",
      "marks": 29
    },
    {
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "subjectId": "01a24076-2015-73d0-84c5-e09509f51fda",
      "status": "PRESENT",
      "marks": 44
    },
    {
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "subjectId": "01a24076-2022-7b22-a493-b0943e2ccb40",
      "status": "PRESENT",
      "marks": 29
    },
    {
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "subjectId": "01a24076-202a-7541-8823-a2cf608e3000",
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

Request: `POST /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/marks/upload`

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
    "id": "01a24077-2749-7e00-9fda-25b2a39ba908",
    "code": "MKS-0001"
  }
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/results</code></summary>

Request: `GET /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/results?sectionId=01a24076-1f81-7091-8a31-873a97993eb7`

Response `200`:

```json
{
  "exam": {
    "id": "01a24077-2647-7c43-becf-787d2c415405",
    "name": "Unit test 3 (November 2026)",
    "status": "OPEN"
  },
  "gradingScheme": {
    "id": "01a24077-2561-7651-8062-f9b210271e23",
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
  "subjects": [
    {
      "examSubjectId": "01a24077-2647-7c43-becf-788b3e457a87",
      "subjectId": "01a24076-2015-73d0-84c5-e09509f51fda",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-16",
      "portion": "Functions, Matrices",
      "chapters": [
        {
          "id": "01a24076-205d-7262-b3bc-6010bcddb66b",
          "name": "Matrices"
        },
        {
          "id": "01a24076-205d-7262-b3bc-6002bb077126",
          "name": "Mathematical Induction"
        }
      ]
    },
    {
      "examSubjectId": "01a24077-2647-7c43-becf-78914937209d",
      "subjectId": "01a24076-2022-7b22-a493-b0943e2ccb40",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "examDate": "2026-11-17",
      "portion": null,
      "chapters": []
    },
    {
      "examSubjectId": "01a24077-2647-7c43-becf-78aca7c7a589",
      "subjectId": "01a24076-202a-7541-8823-a2cf608e3000",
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
      "id": "01a24076-1f81-7091-8a31-873a97993eb7",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f"
    }
  ],
  "summary": {
    "students": 2,
    "passed": 2,
    "failed": 0,
    "incomplete": 0,
    "averagePercentage": 74.5
  },
  "students": [
    {
      "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
      "admissionNo": "SVJC/26/0001",
      "fullName": "Aarav Reddy",
      "rollNo": "101",
      "section": {
        "id": "01a24076-1f81-7091-8a31-873a97993eb7",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "subjectIds": [
        "01a24076-2015-73d0-84c5-e09509f51fda",
        "01a24076-2022-7b22-a493-b0943e2ccb40",
        "01a24076-202a-7541-8823-a2cf608e3000",
        "01a24076-2030-74c2-916e-ce3732978cc7"
      ],
      "marks": {
        "01a24076-2015-73d0-84c5-e09509f51fda": {
          "status": "PRESENT",
          "marks": 44
        },
        "01a24076-2022-7b22-a493-b0943e2ccb40": {
          "status": "PRESENT",
          "marks": 29
        },
        "01a24076-202a-7541-8823-a2cf608e3000": {
          "status": "PRESENT",
          "marks": 47
        },
        "01a24076-2030-74c2-916e-ce3732978cc7": {
          "status": "PRESENT",
          "marks": 37
        }
      },
      "total": 157,
      "maxTotal": 200,
      "percentage": 78.5,
      "result": "PASS",
      "subjectGrades": {
        "01a24076-2015-73d0-84c5-e09509f51fda": "A2",
        "01a24076-2022-7b22-a493-b0943e2ccb40": "C",
        "01a24076-202a-7541-8823-a2cf608e3000": "A1",
        "01a24076-2030-74c2-916e-ce3732978cc7": "B1"
      },
      "grade": "B1",
      "gpa": 8,
      "sectionRank": 1,
      "examRank": 1
    },
    {
      "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
      "admissionNo": "SVJC/26/0002",
      "fullName": "Bhavya Sharma",
      "rollNo": null,
      "section": {
        "id": "01a24076-1f81-7091-8a31-873a97993eb7",
        "label": "Junior (1st Year) › MPC › Regular (IPE) › A"
      },
      "subjectIds": [
        "01a24076-2015-73d0-84c5-e09509f51fda",
        "01a24076-2022-7b22-a493-b0943e2ccb40",
        "01a24076-202a-7541-8823-a2cf608e3000",
        "01a24076-2030-74c2-916e-ce3732978cc7"
      ],
      "marks": {
        "01a24076-2015-73d0-84c5-e09509f51fda": {
          "status": "PRESENT",
          "marks": 38
        },
        "01a24076-2022-7b22-a493-b0943e2ccb40": {
          "status": "PRESENT",
          "marks": 44
        },
        "01a24076-202a-7541-8823-a2cf608e3000": {
          "status": "PRESENT",
          "marks": 29
        },
        "01a24076-2030-74c2-916e-ce3732978cc7": {
          "status": "PRESENT",
          "marks": 30
        }
      },
      "total": 141,
      "maxTotal": 200,
      "percentage": 70.5,
      "result": "PASS",
      "subjectGrades": {
        "01a24076-2015-73d0-84c5-e09509f51fda": "B1",
        "01a24076-2022-7b22-a493-b0943e2ccb40": "A2",
        "01a24076-202a-7541-8823-a2cf608e3000": "C",
        "01a24076-2030-74c2-916e-ce3732978cc7": "C"
      },
      "grade": "B2",
      "gpa": 6.75,
      "sectionRank": 2,
      "examRank": 2
    }
  ]
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/uploads</code></summary>

Request: `GET /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/uploads`

Response `200`:

```json
[
  {
    "id": "01a24077-2749-7e00-9fda-25b2a39ba908",
    "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
    "number": 1,
    "examId": "01a24077-2647-7c43-becf-787d2c415405",
    "fileName": "english.csv",
    "totalRows": 5,
    "savedCount": 4,
    "excludedCount": 1,
    "uploadedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
    "createdAt": "2026-12-04T09:51:20.393Z",
    "code": "MKS-0001",
    "uploadedByName": "Lakshmi Prasad"
  }
]
```

</details>

<details><summary><code>GET /api/v1/marks-uploads/{id}</code></summary>

Request: `GET /api/v1/marks-uploads/01a24077-2749-7e00-9fda-25b2a39ba908`

Response `200`:

```json
{
  "id": "01a24077-2749-7e00-9fda-25b2a39ba908",
  "organizationId": "01a24076-166d-7691-8059-f9c147c3ed2b",
  "number": 1,
  "examId": "01a24077-2647-7c43-becf-787d2c415405",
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
  "uploadedBy": "01a24076-16de-71d1-ad1c-e7295f3a78a2",
  "createdAt": "2026-12-04T09:51:20.393Z",
  "code": "MKS-0001",
  "uploadedByName": "Lakshmi Prasad",
  "exam": {
    "id": "01a24077-2647-7c43-becf-787d2c415405",
    "name": "Unit test 3 (November 2026)"
  }
}
```

</details>

<details><summary><code>GET /api/v1/grading-schemes</code></summary>

Request: `GET /api/v1/grading-schemes`

Response `200`:

```json
[
  {
    "id": "01a24077-2561-7651-8062-f9b210271e23",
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
  "id": "01a24077-2561-7651-8062-f9b210271e23",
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

<details><summary><code>PATCH /api/v1/grading-schemes/{id}</code></summary>

Request: `PATCH /api/v1/grading-schemes/01a24077-2561-7651-8062-f9b210271e23`

```json
{
  "name": "Board grades (2026)"
}
```

Response `200`:

```json
{
  "id": "01a24077-2561-7651-8062-f9b210271e23",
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

Request: `DELETE /api/v1/grading-schemes/01a24077-256d-7310-8ba5-ca88edad15fe`

Response `200`:

```json
{
  "deleted": true
}
```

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
  "hasLogo": false
}
```

</details>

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
  ]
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
  "hasLogo": false
}
```

</details>

<details><summary><code>GET /api/v1/report-card-settings/logo</code></summary>

Request: `GET /api/v1/report-card-settings/logo`

Response `200`:

A file: `image/png`, 70 bytes.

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

<details><summary><code>DELETE /api/v1/report-card-settings/logo</code></summary>

Request: `DELETE /api/v1/report-card-settings/logo`

Response `200`:

```json
{
  "hasLogo": false
}
```

</details>

<details><summary><code>GET /api/v1/exams/{id}/report-cards</code></summary>

Request: `GET /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/report-cards?sectionId=01a24076-1f81-7091-8a31-873a97993eb7`

Response `200`:

A file: `application/pdf`, 5251 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20Junior%20(1st%20Year)%20_%20MPC%20_%20Regular%20(IPE)%20_%20A%20report%20cards.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/report-cards/{studentId}</code></summary>

Request: `GET /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/report-cards/01a24077-19cc-7042-8222-a71c26689fb1`

Response `200`:

A file: `application/pdf`, 3135 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20SVJC_26_0001%20report%20card.pdf`.

</details>

<details><summary><code>GET /api/v1/exams/{id}/overview</code></summary>

Request: `GET /api/v1/exams/01a24077-2647-7c43-becf-787d2c415405/overview`

Response `200`:

```json
{
  "exam": {
    "id": "01a24077-2647-7c43-becf-787d2c415405",
    "name": "Unit test 3 (November 2026)",
    "status": "LOCKED"
  },
  "everything": {
    "students": 4,
    "passed": 2,
    "failed": 0,
    "incomplete": 2,
    "passPercentage": 100,
    "averagePercentage": 74.5,
    "highestPercentage": 78.5,
    "toppers": [
      {
        "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
        "fullName": "Aarav Reddy",
        "admissionNo": "SVJC/26/0001",
        "percentage": 78.5,
        "examRank": 1
      },
      {
        "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
        "fullName": "Bhavya Sharma",
        "admissionNo": "SVJC/26/0002",
        "percentage": 70.5,
        "examRank": 2
      }
    ]
  },
  "byBranch": [
    {
      "id": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
      "label": "KPHB Campus",
      "students": 4,
      "passed": 2,
      "failed": 0,
      "incomplete": 2,
      "passPercentage": 100,
      "averagePercentage": 74.5,
      "highestPercentage": 78.5,
      "toppers": [
        {
          "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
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
      "id": "01a24076-1ef1-78d0-baed-4c909010b692",
      "label": "Junior (1st Year) › MPC",
      "students": 4,
      "passed": 2,
      "failed": 0,
      "incomplete": 2,
      "passPercentage": 100,
      "averagePercentage": 74.5,
      "highestPercentage": 78.5,
      "toppers": [
        {
          "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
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
      "id": "01a24076-1f81-7091-8a31-873a97993eb7",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › A",
      "students": 2,
      "passed": 2,
      "failed": 0,
      "incomplete": 0,
      "passPercentage": 100,
      "averagePercentage": 74.5,
      "highestPercentage": 78.5,
      "toppers": [
        {
          "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
          "fullName": "Aarav Reddy",
          "admissionNo": "SVJC/26/0001",
          "percentage": 78.5,
          "examRank": 1
        },
        {
          "studentId": "01a24077-1a18-7300-850e-dfc523780dbf",
          "fullName": "Bhavya Sharma",
          "admissionNo": "SVJC/26/0002",
          "percentage": 70.5,
          "examRank": 2
        }
      ]
    },
    {
      "id": "01a24076-1f93-7081-8678-730b5cb8dd78",
      "label": "Junior (1st Year) › MPC › Regular (IPE) › B (English medium)",
      "students": 2,
      "passed": 0,
      "failed": 0,
      "incomplete": 2,
      "passPercentage": null,
      "averagePercentage": null,
      "highestPercentage": null,
      "toppers": []
    }
  ],
  "subjects": [
    {
      "subjectId": "01a24076-2015-73d0-84c5-e09509f51fda",
      "code": "MATH1A",
      "name": "Mathematics IA",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 82,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a24076-2022-7b22-a493-b0943e2ccb40",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 73,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a24076-202a-7541-8823-a2cf608e3000",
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
      "subjectId": "01a24076-2030-74c2-916e-ce3732978cc7",
      "code": "ENG",
      "name": "English (Paper I)",
      "maxMarks": 50,
      "students": 4,
      "averagePercentage": 71,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a24076-2022-7b22-a493-b0943e2ccb40",
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "students": 2,
      "averagePercentage": 73,
      "passPercentage": 100,
      "highest": 44
    },
    {
      "subjectId": "01a24076-202a-7541-8823-a2cf608e3000",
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

<details><summary><code>GET /api/v1/exam-overview</code></summary>

Request: `GET /api/v1/exam-overview?academicYearId=01a24076-1e86-7430-8166-a1a10e93fd15`

Response `200`:

```json
[
  {
    "id": "01a24077-2647-7c43-becf-787d2c415405",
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
    "passPercentage": 100,
    "averagePercentage": 74.5
  }
]
```

</details>

## Portal

| Method | Path | What it does | Who may call |
|---|---|---|---|
| `GET` | `/api/v1/portal/me` | Portal: who is logged in and their children | Parent or student (portal login) |
| `GET` | `/api/v1/portal/students/{id}` | Portal: a child's details | Parent or student (portal login) |
| `GET` | `/api/v1/portal/students/{id}/attendance` | Portal: a child's attendance | Parent or student (portal login) |
| `POST` | `/api/v1/portal/students/{id}/leave-requests` | Portal: request leave for a child | Parent or student (portal login) |
| `GET` | `/api/v1/portal/students/{id}/exams` | Portal: a child's locked exams | Parent or student (portal login) |
| `GET` | `/api/v1/portal/students/{id}/exams/{examId}` | Portal: a child's result in an exam | Parent or student (portal login) |
| `GET` | `/api/v1/portal/students/{id}/exams/{examId}/report-card` | Portal: a child's report card (PDF) | Parent or student (portal login) |
| `POST` | `/api/v1/students/{id}/portal-access` | Give a parent or the student a portal login | Permission `students.student.update` |
| `DELETE` | `/api/v1/students/{id}/portal-access/{userId}` | Remove a portal login | Permission `students.student.update` |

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
      "id": "01a24077-19cc-7042-8222-a71c26689fb1",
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

Request: `GET /api/v1/portal/students/01a24077-19cc-7042-8222-a71c26689fb1`

Response `200`:

```json
{
  "id": "01a24077-19cc-7042-8222-a71c26689fb1",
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

Request: `GET /api/v1/portal/students/01a24077-19cc-7042-8222-a71c26689fb1/attendance?from=2026-12-01&to=2026-12-04`

Response `200`:

```json
{
  "from": "2026-12-01",
  "to": "2026-12-04",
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
      "date": "2026-12-04",
      "status": "PRESENT",
      "remark": null,
      "inTime": null,
      "source": "MANUAL"
    },
    {
      "date": "2026-12-03",
      "status": "ABSENT",
      "remark": null,
      "inTime": null,
      "source": "MANUAL"
    },
    {
      "date": "2026-12-01",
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

Request: `POST /api/v1/portal/students/01a24077-19cc-7042-8222-a71c26689fb1/leave-requests`

```json
{
  "fromDate": "2026-12-24",
  "toDate": "2026-12-24",
  "reason": "Family function"
}
```

Response `201`:

```json
{
  "id": "01a24077-2b1e-7602-874c-9ab8773e4904",
  "branchId": "01a24076-16f9-72f1-bee0-94ad6cd2ed3f",
  "person": "STUDENT",
  "studentId": "01a24077-19cc-7042-8222-a71c26689fb1",
  "userId": null,
  "personName": "Aarav Reddy",
  "fromDate": "2026-12-24",
  "toDate": "2026-12-24",
  "halfDay": false,
  "reason": "Family function",
  "status": "PENDING",
  "requestedByName": "Srinivas Reddy",
  "decidedByName": null,
  "decidedAt": null,
  "decisionNote": null,
  "createdAt": "2026-12-04T09:51:21.374Z"
}
```

</details>

<details><summary><code>GET /api/v1/portal/students/{id}/exams</code></summary>

Request: `GET /api/v1/portal/students/01a24077-19cc-7042-8222-a71c26689fb1/exams`

Response `200`:

```json
[
  {
    "exam": {
      "id": "01a24077-2647-7c43-becf-787d2c415405",
      "name": "Unit test 3 (November 2026)",
      "examType": "Unit test",
      "startsOn": "2026-11-16",
      "endsOn": "2026-11-19"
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

Request: `GET /api/v1/portal/students/01a24077-19cc-7042-8222-a71c26689fb1/exams/01a24077-2647-7c43-becf-787d2c415405`

Response `200`:

```json
{
  "exam": {
    "id": "01a24077-2647-7c43-becf-787d2c415405",
    "name": "Unit test 3 (November 2026)",
    "examType": "Unit test",
    "startsOn": "2026-11-16",
    "endsOn": "2026-11-19"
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
      "grade": "A2"
    },
    {
      "code": "PHY",
      "name": "Physics",
      "maxMarks": 50,
      "passMarks": 18,
      "status": "PRESENT",
      "marks": 29,
      "grade": "C"
    },
    {
      "code": "CHE",
      "name": "Chemistry",
      "maxMarks": 50,
      "passMarks": 18,
      "status": "PRESENT",
      "marks": 47,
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

Request: `GET /api/v1/portal/students/01a24077-19cc-7042-8222-a71c26689fb1/exams/01a24077-2647-7c43-becf-787d2c415405/report-card`

Response `200`:

A file: `application/pdf`, 2670 bytes, `attachment; filename*=UTF-8''Unit%20test%203%20(November%202026)%20SVJC_26_0001%20report%20card.pdf`.

</details>

<details><summary><code>POST /api/v1/students/{id}/portal-access</code></summary>

Request: `POST /api/v1/students/01a24077-19cc-7042-8222-a71c26689fb1/portal-access`

```json
{
  "for": "GUARDIAN",
  "guardianId": "01a24077-19d2-7cb1-937c-687dde420b6d",
  "email": "srinivas.reddy@example.com",
  "password": "Parent@123"
}
```

Response `201`:

```json
{
  "id": "01a24077-1cde-7e63-b694-002c263b4e2b",
  "name": "Srinivas Reddy",
  "email": "srinivas.reddy@example.com",
  "kind": "PARENT",
  "status": "ACTIVE"
}
```

</details>

<details><summary><code>DELETE /api/v1/students/{id}/portal-access/{userId}</code></summary>

Request: `DELETE /api/v1/students/01a24077-1a18-7300-850e-dfc523780dbf/portal-access/01a24077-1d3a-7a32-94c2-69b76ee36126`

Response `200`:

```json
{
  "removed": true
}
```

</details>

## How these files are made

1. Start the stack on **empty** sample databases (never on real data), e.g. with `DATABASE_URL=postgres://edu_app:edu_app@localhost:5432/edusamples` and `DIRECT_DATABASE_URL=postgres://edu_owner:edu_owner@localhost:5432/edusamples`: create the `edusamples_*` databases, then `npm run db:migrate && npm run db:seed && npm run build && npm start`.
2. `node scripts/api-samples.mjs` walks through a whole story (organizations, structure, staff, students, attendance, exams, the parent portal) and saves every exchange in `docs/api/samples.json`.
3. `node scripts/api-collection.mjs` joins the gateway's OpenAPI document, the controllers' access rules and the samples into the three files here.
