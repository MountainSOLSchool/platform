# Firebase Patterns

This document describes Firebase integration patterns used in the Mountain SOL platform.

## Cloud Functions (v2)

### Library-Per-Function Architecture

**IMPORTANT**: Each Firebase function MUST be in its own Nx library. This enables granular `nx affected` deployment - only functions that change (or whose dependencies change) are deployed on each commit to main.

**Library location**: `libs/firebase/enrollment-functions/{function-name}/`

**Required files for a new function library**:

```
libs/firebase/enrollment-functions/{function-name}/
├── src/
│   ├── index.ts                    # Export the function
│   └── lib/
│       └── {function-name}.ts      # Function implementation
├── project.json                    # Nx project configuration
├── package.json                    # Package metadata
├── tsconfig.json                   # TypeScript config
└── tsconfig.lib.json               # Library-specific TS config
```

**Steps to create a new function library**:

1. Create the directory structure (see above)

2. Create `project.json`:

```json
{
    "name": "firebase-enrollment-functions-{function-name}",
    "$schema": "../../../../node_modules/nx/schemas/project-schema.json",
    "sourceRoot": "libs/firebase/enrollment-functions/{function-name}/src",
    "projectType": "library",
    "tags": [],
    "targets": {}
}
```

3. Create `package.json`:

```json
{
    "name": "@sol/firebase/enrollment-functions/{function-name}",
    "version": "0.0.1",
    "dependencies": {},
    "private": true
}
```

4. Create `tsconfig.json`:

```json
{
    "extends": "../../../../tsconfig.base.json",
    "compilerOptions": { "module": "es2022" },
    "files": [],
    "include": [],
    "references": [{ "path": "./tsconfig.lib.json" }]
}
```

5. Create `tsconfig.lib.json`:

```json
{
    "extends": "./tsconfig.json",
    "compilerOptions": {
        "outDir": "../../../../dist/out-tsc",
        "declaration": true,
        "types": ["node"]
    },
    "include": ["src/**/*.ts"]
}
```

6. Add path mapping to `tsconfig.base.json`:

```json
"@sol/firebase/enrollment-functions/{function-name}": [
    "libs/firebase/enrollment-functions/{function-name}/src/index.ts"
]
```

7. Export from `apps/functions/src/functions/index.ts`:

```typescript
export { functionName } from '@sol/firebase/enrollment-functions/{function-name}';
```

**Reference implementation**: `libs/firebase/enrollment-functions/get-age-group-units/`

### Shared API Types

Request/response types for Firebase functions are defined in a shared library that both Angular and Firebase functions import from. This ensures type safety across the frontend/backend boundary without creating dependencies on backend code.

**Types library**: `libs/ts/firebase/api-types/`

**Import path**: `@sol/ts/firebase/api-types`

**Pattern**:

1. Define types in `libs/ts/firebase/api-types/src/lib/{feature}.types.ts`
2. Export from `libs/ts/firebase/api-types/src/index.ts`
3. Import in both Angular services and Firebase functions using `import type`

**Reference**: `libs/ts/firebase/api-types/src/lib/class-management.types.ts`

**Usage in Firebase function** (`libs/firebase/enrollment-functions/create-class/src/lib/create-class.ts`):

```typescript
import type { CreateClassRequest, CreateClassResponse } from '@sol/ts/firebase/api-types';
export type { CreateClassRequest, CreateClassResponse };
```

**Usage in Angular** (`libs/angular/firebase/api/src/lib/services/mountain-sol-api.service.ts`):

```typescript
import type { CreateClassRequest, CreateClassResponse } from '@sol/ts/firebase/api-types';
```

### Function Structure

Cloud Functions are located in `/libs/firebase/enrollment-functions/*/src/lib/`.

**Example function**: `libs/firebase/enrollment-functions/donate/src/lib/donate.ts`

**Function Declaration Utility**: The codebase uses a custom `Functions.endpoint` builder instead of raw `onCall`.

**Utility location**: `libs/firebase/functions/src/lib/utilities/functions.utility.ts`

**Key patterns**:

- Use `Functions.endpoint` builder for function declaration
- Declare who may call it (see [Endpoint Access](#endpoint-access)); `.handle()` doesn't compile without this
- Chain `.usingSecrets()` and `.usingStrings()` for configuration
- Complete with `.handle()`; secrets and strings are passed to the handler
- CORS is applied automatically
- Return consistent response shapes with `success` boolean

### Grouping Endpoints

Every deployed function makes releases slower, so endpoints that belong together can share one. `Functions.router` puts them behind one address: `discounts/getDiscount` is the route `getDiscount` of the function `discounts` (`libs/firebase/enrollment-functions/discounts/`).

- **Each route is a normal endpoint** made with `Functions.endpoint`, and still checks access, App Check and limits itself. One without access doesn't compile. The access tests cover every route.
- **Callers use the longer name**: `declareFunction(this.#functions, 'discounts/getDiscount')`. Nothing else changes.
- **Shared by all routes**: memory, time limit and secrets. Keep an endpoint on its own if it needs different ones, or if it takes payments.
- **Moving existing endpoints**: export the old functions too for one release, since open tabs still call them. Removing the export doesn't delete a function; that's done by hand, with David's OK.
- **This is a trial.** The staff Checks page uses one too (`checks`). Others can stay as they are until it has proven itself.

### Endpoint Access

Every endpoint declares exactly one of these. The builder checks it before the handler runs, so handlers never send a 403 for identity or role themselves.

- `.publicAccess(reason)` - anyone, signed in or not. The reason is for reviewers.
- `.signedIn()` - any account, and anyone can make one. Only touch what belongs to `request.caller`.
- `.restrictedToRoles(Role.Admin)` - the caller holds every listed role.
- `.restrictedToStudentFamily('student.id')` - the family of the student whose ID is at that path in the request data, or an admin. Pass `{ allowNewStudent: true }` if the request may leave the ID out.

If you see `The 'this' context of type 'FunctionBuilder<undefined>' is not assignable`, the endpoint is missing its declaration.

**Access rules**: `libs/firebase/functions/src/lib/utilities/access.utility.ts`

**Tests**: `apps/functions-integration-tests/src/tests/endpoint-access.spec.ts` reads the declarations out of the built bundle and tries each endpoint as someone who shouldn't get in. New endpoints are covered automatically, with two exceptions:

- A new public endpoint needs a sample request in `PUBLIC_REQUESTS`. Its response is checked for private student, family and teacher data.
- A `signedIn()` endpoint that takes a record's ID needs a request for another family's record in `SIGNED_IN_REQUESTS`.

The tests prove a declaration is enforced, not that it's the right one. Check the choice in review.

**Public class data**: return classes through `_toPublicClass` (`libs/firebase/enrollment-functions/shared/src/lib/_toPublicClass.ts`). It lists allowed fields, so new fields stay private by default.

**Private links**: `StudentUnitLinkRepository` (`libs/firebase/student/repository/src/lib/utilities/student-unit-link.repository.ts`) is the pattern for a page families open without signing in: a random link ID, given only to the family, that isn't the record's own ID.

### Registering Functions

**Library export**: `libs/firebase/enrollment-functions/index.ts`

**App entry point**: `apps/functions/src/index.ts`

### Scheduled Functions

Use `onSchedule`, as in `libs/firebase/enrollment-functions/check-unfinished-checkouts/`. Deploying one needs `roles/cloudscheduler.admin` on the `github-deployer` account, in dev and production. The emulator never runs them: tests call `runScheduled` (`apps/functions-integration-tests/src/utils/endpoint-access.ts`).

### Path Mapping

Add to `tsconfig.base.json` paths section.

**Example**: See existing entries like `"@sol/firebase/enrollment-functions/donate"`

## Firestore Patterns

### Repository Pattern

The codebase uses repository classes for Firestore access.

**Shared repository example**: `libs/firebase/payments/src/lib/payment.repository.ts`

**Methods**:

- `create()` - Add new document
- `get()` - Retrieve by ID
- `update()` - Update existing document

### Database Objects (DBOs)

Define TypeScript interfaces for Firestore documents.

**Shared DBO example**: `libs/ts/payments/domain/src/lib/payment.dbo.ts`

**Naming**: Use `Dbo` suffix (Database Object) for Firestore document interfaces.

**Location pattern**:

- Shared DBOs go in `libs/ts/*/domain/` (framework-agnostic)
- Function-specific DBOs can be in the function library

### Key Collections

**Classes**: Stored at `semesters/{semesterId}/classes/{classId}`

- Uses `ClassDbo` structure with snake_case fields
- Instructors stored as `DocumentReference` array to `teachers` collection

**Teachers**: Top-level `teachers` collection

- Fields: `first_name`, `last_name`, `archived` (optional)
- Referenced from classes via `DocumentReference` (not string IDs)

**Semesters**: Top-level `semesters` collection

- Fields: `displayName`
- Config at `config/activeSemester` specifies current semester

**Students**: Top-level `students` collection

- Referenced from classes via `DocumentReference` array

### Timestamp Handling

Always use server timestamps for consistency via `FieldValue.serverTimestamp()`.

**Pattern**: Create records with `Omit<DonationDbo, 'timestamp'>` then add timestamp in repository.

**Example**: `libs/firebase/enrollment-functions/donate/src/lib/donate.ts:98-107`

### Last Days

The date pickers save a day as the moment it begins at school. **An end date counts through the end of that day**, so don't compare one with now directly:

- Use `endOfSchoolDay` when reading, and `startOfSchoolDay(now)` when querying (`libs/ts/classes/classes-domain/src/lib/utilities/school-day.utility.ts`).
- `SemesterClass.registrationEndMs` is already the end of the day.
- Leave the saved date as it is, and send staff forms the saved one, so editing never moves it.

## Access to a Student

`_userCanManageStudent()` sends a 403 and returns `false` when the user may not touch a student. **Always return when it's false.** Sending a response does not stop a handler: anything after it still runs.

**Reference**: `libs/firebase/enrollment-functions/get-my-student/src/lib/get-my-student.ts`, tested in `apps/functions-integration-tests/src/tests/student-access.spec.ts`

## Public Class Answers

`availableEnrollmentClasses`, `classesBySemester`, `classes` and `classGroups` answer anyone. They must pass every class through `_toPublicClass()` / `_toPublicGroup()`, which list the allowed fields one by one. Never add anything that identifies a student. `classes` also includes `studentIds` when an admin asks, for recording completed units in the student portal.

`classPages` serves web pages, so it's a plain `onRequest`: `Functions.endpoint` refuses visitors without an `Origin`. It declares its `access` by hand for the access tests, and Hosting caches its pages. `firebase.json` header rules replace a function's headers on 200s only (the emulator does it on every answer), so `/our-classes` has its own rule after the `no-store` one, and errors keep the function's `no-store`. Reference: `libs/firebase/enrollment-functions/class-pages/src/lib/class-pages.ts`.

**Reference**: `libs/firebase/enrollment-functions/shared/src/lib/_toPublicClass.ts`, tested in `apps/functions-integration-tests/src/tests/public-class-fields.spec.ts`

## The New Enrollment Switch

Endpoints that only the new enrollment uses declare `.partOfNewEnrollment()`, which refuses everyone but admins until `config/newEnrollment` has `isOpen: true`. A missing setting means off. It's read on every request, so changing it needs no release. Hiding pages isn't enough.

**Reference**: `libs/firebase/functions/src/lib/utilities/new-enrollment.utility.ts`, tested in `apps/functions-integration-tests/src/tests/endpoint-access.spec.ts`

## Family Details

Details that brothers and sisters share (contact, address, guardians, pickup, emergency contacts, doctor, insurance) live in `families/{uid}` and are copied onto each child, so rosters, info sheets and reports keep reading only `students`.

- **Children's records win.** The current enrollment and staff tools change them without knowing about the family. The stored family settles which version is the family's when children differ, and holds details entered before there are children.
- **A child whose details differ keeps them** when the family is saved, unless the parent names that child for that section in `alsoUpdate`. The difference can matter, such as who may pick them up.
- **Whether a guardian lives with a child** stays on the child.
- `saveFamily` answers 200 with `problems` when something needs fixing, because callable errors can't carry details to the page.

### Children and progress

- **A child who hasn't enrolled yet** lives in `families/{uid}/children`, not `students`, so staff lists don't fill up with children who never enroll. `saveChild` writes to whichever record the child has.
- **Unfinished answers and who's going** live in `families/{uid}/progress/current`. The answers are unchecked, so they're stored as text and never read as details. They can include health notes: ones older than 30 days are dropped the next time the parent opens the enrollment.
- **Medication permission** is stored as the words `Yes` and `No`, and as a boolean on older records. `'No'` is truthy: compare the value, don't just test it.

**Reference**: `libs/firebase/student/family/src/lib/child-sections.ts`, `progress.ts`

**Reference**: `libs/firebase/student/family/src/lib/family.ts` (rules), `family-sections.ts` (which student fields belong to each section)

### Two-year review

Details have to be checked every two years, by the same rule as the current enrollment. What a parent has saved or confirmed is in `reviewed` on their progress, by section, for 30 days. Checkout refuses until the family's sections and those of each child who is due are all there, then sets `last_reviewed_student_info_timestamp`, which both enrollments read. Saving a section counts as checking it, except for sections that only changed along with another (`shown`).

**Reference**: `libs/firebase/student/family/src/lib/review.ts`, tested in `apps/functions-integration-tests/src/tests/review.spec.ts`

### Permissions and signatures

- **Short summaries are off** until they're approved: only the full text has had a legal review. `ARE_SUMMARIES_APPROVED` in `first-wording.ts` turns them on. While it's false the server empties them before anything else sees them, including new wording an admin publishes
- **Wording is versioned and never edited.** Version 1 is in code, word for word what the current enrollment shows: `first-wording.ts`. An admin publishes later ones to `permissions/{id}/versions/{version}`.
- **A signature keeps a full copy of the wording** in `signatures`, with who signed, when, and for which children. Never update or delete one. The parent is emailed the same words in the same transaction.
- **`families/{uid}/progress/current` says whether a signature still counts** for the enrollment in progress. It stops counting after 30 days, when the wording changes, or when a signed child's name or health details change, because signing says those are correct.
- **A signature covers a semester.** Checkout keeps what a child was signed for in `families/{uid}/signed/{childId}`, so adding a class to the same semester needs no new one. It stops counting when the wording changes, or the child's name or health details do, which `fingerprintOf()` notices: `earlier-signature.ts`
- **Checkout checks every child is signed for**, now or earlier. It keeps a new child's id when making their student record, because signatures are found by child id.
- **The info sheet shows the newest medical release** from `signatures` or from an enrollment's `releaseSignatures`. Addendums have no signature, so never read only the latest enrollment.

**Reference**: `libs/firebase/student/permissions/src/lib/permission.repository.ts`, tested in `apps/functions-integration-tests/src/tests/permissions.spec.ts`

## Email Integration

Code queues an email by adding a document to the `mail` collection, and `sendQueuedMail` sends it. Never send any other way. How it works, what to check when one doesn't arrive, and the move off the Trigger Email extension: `docs/email-sending.md`.

### Sending Transactional Emails

Links in emails start with `PORTAL_URL` (`.env.dev`, `.env.prod`). Never put a link in an email that signs someone in to more than its reader should see: confirmations get forwarded, and an account shows health details.

Emails are sent by writing to the `mail` collection. The `PaymentHandler` does this automatically.

**Handler email sending**: `libs/firebase/payments/src/lib/payment-handler.ts` (sendConfirmationEmail method)

**Required fields**:

- `to` - Recipient email
- `message.subject` - Email subject
- `message.from` - Sender (must be verified in Amazon SES)
- `message.html` - HTML version
- `message.text` - Plain text version

Until the extension is uninstalled, a `replyTo` that has to work goes at the top of the document, next to `to`. The extension ignores the one in `message`.

**Reference**: `libs/firebase/enrollment-functions/send-queued-mail/src/lib/deliver-mail.ts`

**Limiting how often someone can send one**: number the documents per person and day and use `create()`, so the emails are their own counter. See `emailStaff` in `libs/firebase/enrollment-functions/send-enrollment-comment/src/lib/send-enrollment-comment.ts`.

### Email Strategy Pattern

Email content is generated using the **Strategy Pattern** for flexibility.

**Strategy interface**: `libs/ts/payments/domain/src/lib/payment-email.strategy.ts`

**Implementations**:

- `ServicePaymentEmailStrategy` - No tax language (`libs/firebase/payments/src/lib/email-strategies/service-payment.email-strategy.ts`)
- `DonationEmailStrategy` - Includes 501(c)(3) info (`libs/firebase/payments/src/lib/email-strategies/donation.email-strategy.ts`)

**Best Practices**:

- Keep HTML simple (email clients have limited CSS support)
- Use inline styles in `<head>` (not inline on elements)
- Test across email clients
- Share common styles via `base-email.styles.ts`

### Email for Receipts

For donation/payment receipts, include:

- Organization name
- Tax ID (EIN) for 501(c)(3) organizations (donations only)
- Transaction details (amount, date, method)
- Purpose/invoice number (service payments)
- Contact information

**Reference**: See email strategy implementations in `libs/firebase/payments/src/lib/email-strategies/`

## Braintree Payment Integration

### Backend: Payment Token Generation

**Function**: See enrollment functions for payment token generation pattern

**Key logic**:

- Anonymous tokens for guest checkout
- Customer tokens with vault access for logged-in users
- Use `request.auth?.uid` for authenticated user ID

### Payment Processing Architecture

Payment processing uses a **Template Method** pattern with **Strategy** and **Factory** patterns.

**Template Method**: `libs/firebase/payments/src/lib/payment-handler.ts`

- Defines the processing skeleton: validate → create record → process → update → send email
- Concrete handlers implement `getFactory()` to provide type-specific behavior

**Factory Pattern**: Each payment type has a factory that provides:

- `validate(request)` - Type-specific validation
- `createPayment(request)` - Creates the PaymentDbo
- `getEmailStrategy()` - Returns the appropriate email strategy

**Factories**:

- `ServicePaymentFactory` (`libs/firebase/payments/src/lib/factories/service-payment.factory.ts`)
- `DonationFactory` (`libs/firebase/payments/src/lib/factories/donation.factory.ts`)

**Strategy Pattern**: Email generation varies by payment type

- `ServicePaymentEmailStrategy` - No tax language
- `DonationEmailStrategy` - Includes 501(c)(3) info

### Cloud Functions (Thin Wrappers)

Cloud Functions are thin wrappers that wire up handlers:

**Example**: `libs/firebase/enrollment-functions/payment/src/lib/payment.ts`

Pattern:

1. Create Braintree instance with secrets
2. Create appropriate handler
3. Call `handler.handle(request.body.data)`
4. Return result

### Error Handling

The `PaymentHandler` returns structured results:

- Success: `{ success: true, paymentId, transactionId, amount }`
- Failure: `{ success: false, errors, message }`

Braintree errors are extracted via `errors?.deepErrors()`

## Configuration Management

### Secrets

Secrets are stored in Firebase Secret Manager and accessed via `getSecrets()`.

**Usage**: Import from `@sol/firebase/config/server`

### Environment-Specific Strings

Non-sensitive configuration via `getStrings()`.

**Usage**: Import from `@sol/firebase/config/server`

## Function Deployment

### Environment Configuration

Functions use environment-specific configuration loaded at runtime.

**Pattern**: Call `getSecrets()` and `getStrings()` inside function handlers, not at module level

### Instance Limit and Memory

Every function runs on one instance at most, with 512 MiB of memory, which answers up to 80 requests at once. That is plenty for our traffic, and it keeps releases inside the project's Cloud Run CPU quota.

- **Where**: `apps/functions/src/global-options.ts`
- **Order matters**: `apps/functions/src/main.ts` imports it first, because a function takes its options when it is defined. Set later, they are silently ignored. `apps/functions/src/main.spec.ts` checks every deployed function.
- **Exceptions**: a function's own options win. List the function as an exception in the spec, and say why it needs more.

### CORS and Security

Cloud Functions v2 automatically handles CORS for callable functions (using `onCall`).

For HTTP functions (using `onRequest`), configure CORS manually.

`Functions.endpoint` answers only the sites in `ALLOWED_ORIGINS` (`.env.dev`, `.env.prod`). To serve the portal at another address, add it there, to Firebase Auth's authorized domains, to the App Check site key's domains, to the website restrictions of the browser API key (`apiKey` in `sol-firebase-config.ts`), and to Braintree for Apple Pay. Without the API key step the pages load but nobody can sign in.

Our own links use `PORTAL_URL` (emails), `ORIGIN` in `libs/ts/classes/class-pages/src/lib/links.ts`, `render-enrollment-email.ts` and `robots.txt`. Change them together: each address has its own sign-in, so families sent between two would have to sign in twice.

Google sign-in keeps using `authDomain` in `sol-firebase-config.ts`, so it needs nothing more.

## Database Security Rules

Located in `firestore.rules` at repository root.

**Pattern**:

- Define collections and their access rules
- Use `request.auth` to check authentication
- Use `request.auth.uid` to verify ownership

## Best Practices

### 1. Validate Input Early

**Example**: `libs/firebase/enrollment-functions/donate/src/lib/donate.ts:71-77`

Return early with 400 status for invalid input.

### 2. Use Transactions for Related Writes

When updating multiple documents that must stay consistent, use Firestore transactions.

**Reference**: Look for existing transaction usage in enrollment functions

### 3. Error Logging

Always log errors for debugging with `console.error()`.

**Example**: `libs/firebase/enrollment-functions/donate/src/lib/donate.ts:131-134`

### 4. Return Consistent Response Shapes

**Success**: `{ success: true, transactionId: string, message: string }`

**Failure**: `{ success: false, message: string }`

**Example**: `libs/firebase/enrollment-functions/donate/src/lib/donate.ts:136-141, 161-163`

### 5. Keep Functions Focused

- One function = one responsibility
- Extract shared logic to utilities (`@sol/firebase/payments` for payment processing)
- Don't combine unrelated operations

### 6. Use Compositional Patterns

For related functionality with variations:

- **Factory Pattern** - Different validation/creation per type
- **Strategy Pattern** - Different behaviors (email content)
- **Template Method** - Shared processing flow with extension points

**Reference**: `libs/firebase/payments/` for payment processing patterns

## Firestore Composite Indexes

**The emulator does not enforce composite indexes.** A query can pass every
local run, the integration suite and the full e2e, and still fail in production
with `FAILED_PRECONDITION: The query requires an index`. That is how the
recent-years contact audience shipped broken (#314).

Firestore requires a declared composite index when a query combines:

- a range/inequality (`<`, `<=`, `>`, `>=`) on one field with **any** filter on
  another,
- a filter on one field with an `orderBy` on another,
- `array-contains` / `array-contains-any` with any other filter or `orderBy`,
- more than one `orderBy` field.

Multiple _equality_ filters alone do not need one — Firestore merges
single-field indexes — but the analyzer flags them anyway. Over-declaring is
harmless; under-declaring takes production down.

**The guardrail**: `tools/check-firestore-indexes.ts` walks every Firestore
query in `libs/firebase/**`, `apps/functions/src/**` and `tools/**`, derives the
indexes they need, and diffs against `firestore.indexes.json`. It runs as the
**Firestore Indexes** PR gate and prints paste-ready JSON for anything missing.
It understands both `.collection().where()` chains and this repo's
`DatabaseUtility.fetchMatchingDocuments(col, [field, op, value], ...)` helper,
whose filters live in variadic tuples.

**Field order is not cosmetic.** A composite index must list `array-contains`
first, then equality fields, then the range/inequality field, then `orderBy`
fields. An index in any other order is created happily by Firestore and never
used, so a query written range-first (`['registration_end_date', '>=', now],
['live', '==', true]`) needs `(live, registration_end_date)` — not the order it
appears in the source.

Run it locally with `npx tsx tools/check-firestore-indexes.ts` (add `--verbose`
to see every query it found). To exempt a query, put
`// firestore-index-analyzer-ignore: <reason>` on the line above it.

**Deployment**: `deploy_firestore_indexes_dev` and `deploy_firestore_indexes` in
`firebase-functions-merge.yml` deploy `firestore.indexes.json` to each project
when that file changes. They run outside the approval chain because index builds
are asynchronous and additive. Neither uses `--force`, so indexes present in a
project but absent from the file are reported as a warning rather than deleted.

Ported from maple-and-spruce, where the same analyzer was written after a
composite-index gap caused a 20-day production outage.
