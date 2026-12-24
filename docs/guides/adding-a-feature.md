# Adding a feature, step by step

Example: a **Subjects** list for an organization (name + code). First pick the **service** that keeps this kind of data (README, "The services"); subjects belong to `apps/academic`. Copy the shape of a feature folder there, e.g. `apps/academic/src/modules/branches/`.

A new area that fits no service gets its own service: copy a small one (`apps/audit`), add it to `libs/common/src/services.ts`, `nest-cli.json`, `scripts/services.mjs`, `scripts/databases.mjs`, `docker-compose.yml` and `test/platform.ts` (ADR-0040).

## 1. The table: `apps/academic/prisma/schema.prisma`

```prisma
/// A subject taught in the organization, e.g. "Mathematics".
model Subject {
  id             String   @id @default(uuid(7)) @db.Uuid
  organizationId String   @map("organization_id") @db.Uuid
  name           String
  code           String
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz
  updatedAt      DateTime @updatedAt @map("updated_at") @db.Timestamptz

  @@unique([organizationId, code])
  @@map("subjects")
}
```

Organizations live in the Tenant service's database, so `organization_id` is a plain id here: no relation to `Organization`. The same goes for any id kept by another service (a student, a user).

## 2. The migration

```sh
npm run db:migration -- academic add_subjects
```

Open the new `apps/academic/prisma/migrations/<date>_add_subjects/migration.sql` and add the **row security** lines at the end (the table belongs to an organization):

```sql
ALTER TABLE "subjects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subjects" FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_isolation ON "subjects"
  USING (current_setting('app.bypass_rls', true) = 'on'
         OR "organization_id"::text = current_setting('app.organization_id', true))
  WITH CHECK (current_setting('app.bypass_rls', true) = 'on'
         OR "organization_id"::text = current_setting('app.organization_id', true));
```

Then `npm run db:migrate`.

## 3. The permission: `libs/common/src/permissions.ts`

Permissions are listed per resource, with its actions:

```ts
{ key: 'academic.subject', module: 'academic', group: 'Academic', label: 'Subjects', actions: CRUD },
```

This gives `academic.subject.view`, `.create`, `.update` and `.delete` (this one already exists). `module: 'academic'` means they only work when the Academic module is switched on. The Organization admin gets new permissions automatically; for other predefined roles, add them in `apps/identity/src/modules/roles/predefined-roles.ts` (new organizations) or ask the super admin to tick them (existing ones).

## 4. The feature folder: `apps/academic/src/modules/subjects/`

```
subjects/
  dto/subject.dto.ts        CreateSubjectDto with @IsString(), @Length(...)
  subjects.service.ts       list / create / update / delete
  subjects.controller.ts    the routes
  subjects.module.ts        @Module({ controllers: [...], providers: [...] })
```

The service always works inside the organization, checks the permission **at the record's place** (if the record belongs to a branch), and writes the audit log with that place:

```ts
create(organizationId: string, dto: CreateSubjectDto, actor: CurrentUser) {
  const place = { branchId: dto.branchId };
  if (!can(actor, 'academic.subject.create', place)) {       // libs/common/src/scope.ts
    throw new ForbiddenException('Your roles don\'t allow this at this branch');
  }
  return this.prisma.forOrganization(organizationId, async (db) => {
    const subject = await db.subject.create({ data: { ...dto, organizationId } });
    await this.audit.log(db, actor, {
      action: 'create', entity: 'subject', entityId: subject.id, ...place,
    });
    return subject;
  });
}
```

Lists are filtered to what the user may see with `reachOf(actor, 'academic.subject.view')` (see `apps/academic/src/modules/branches/branches.service.ts`).

Need another service's data (a student's name, a user's email)? Call it with its client from `libs/common/src/clients`, never its database. Something other services must react to? Publish an event (`libs/common/src/events`).

Every controller method says who may call it:

```ts
@Post('subjects')
@RequirePermission('academic.subject.create')   // has it somewhere; the service checks the place
create(@OrganizationId() organizationId: string, @Body() body: CreateSubjectDto,
       @CurrentUser() user: CurrentUserType) {
  return this.subjects.create(organizationId, body, user);
}
```

## 5. Register it: `apps/academic/src/app.module.ts`

Add `SubjectsModule` to `imports`.

## 6. Test it: unit tests next to the code, and `test/subjects.e2e-spec.ts`

Unit tests (`subjects.service.spec.ts`, no database: the Prisma client and other services' clients are replaced by fakes) cover every rule and error of the service; coverage must stay at 80 % or more (`npm run test:cov`).

End-to-end tests at least: the happy path, a user without the permission gets 403, **organization B can't see organization A's subjects** (404 / empty list), and **a branch admin can't touch another branch**. Copy the patterns from `test/organization.e2e-spec.ts` and `test/places.e2e-spec.ts`.

## 7. Check

```sh
npm run lint && npm run typecheck && npm run test:cov && npm run test:e2e
```

Swagger (`/api/docs`) shows the new routes automatically, and the gateway routes them without any change.

Put each new endpoint in the flow where people use it (`scripts/api-flows.mjs`), give it a line in `scripts/api-summaries.txt` and a call in `scripts/api-samples.mjs`, then make the API reference and the playground again: [How these files are made](../api/README.md#how-these-files-are-made). The script stops and names any endpoint that is in no flow.
