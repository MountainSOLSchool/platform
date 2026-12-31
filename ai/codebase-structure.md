# Codebase Structure

This document describes the architecture and organization of the Mountain SOL platform monorepo.

## Monorepo Overview

The codebase uses **Nx** for monorepo management with the following structure:

```
platform/
├── .devcontainer/             # GitHub Codespaces configuration
├── apps/                      # Application projects
│   ├── enrollment-portal/     # Angular app (localhost:4200)
│   ├── student-portal/        # Next.js app (localhost:4201)
│   └── functions/             # Firebase Functions entry point
├── libs/                      # Shared libraries
│   ├── angular/               # Angular-specific libraries
│   ├── firebase/              # Firebase utilities and functions
│   ├── react/                 # React-specific libraries
│   └── ts/                    # Framework-agnostic TypeScript
├── public/                    # Static assets
├── ai/                        # AI assistant documentation
└── [config files]
```

## Applications (`/apps`)

### enrollment-portal

The main Angular application for student enrollment, donations, and payments.

**Key directories**:
```
apps/enrollment-portal/
├── src/
│   ├── app/
│   │   ├── donate-full.component.ts    # Donation page (/make-donation)
│   │   ├── payment.component.ts        # Service payment page (/make-payment)
│   │   ├── giving.css                  # Shared look of the donation and payment pages
│   │   └── tshirts-component/           # T-shirt orders
│   ├── assets/
│   └── environments/
└── project.json
```

### student-portal

The Next.js application for students to track progress and view learning materials.

**Key directories**:
```
apps/student-portal/
├── app/                         # Next.js App Router
├── public/                      # Static assets
└── project.json                 # Nx configuration
```

**Port**: `localhost:4201`

### functions

Entry point for Firebase Cloud Functions. Imports and exports functions from libraries.

```typescript
// apps/functions/src/index.ts
import * as enrollmentFunctions from '@sol/firebase/enrollment-functions';

export const donate = enrollmentFunctions.donate;
export const paymentToken = enrollmentFunctions.paymentToken;
```

## Libraries (`/libs`)

### Angular Libraries (`/libs/angular`)

Organized by feature/domain:

#### `/libs/angular/classes/`
Class enrollment workflow components:
- `class-enrollment/` - Enrollment flow
- `class-list/` - Class browsing
- `class-calendar/` - Calendar views

#### `/libs/angular/braintree-client/`
Braintree payment integration:
- `components/payment-collector/` - Saved cards, a new card or Venmo
- `components/card-fields/` - Braintree's boxes for a new card
- `components/wallet-button/` - Apple Pay and Google Pay
- `services/payment.service.ts` - Token management

#### `/libs/angular/auth/`
Authentication services:
- `user/` - User service and authentication state

#### `/libs/angular/admin/`
Admin-only features:
- `students/` - Student management
- `enrollments/` - Enrollment management
- `class-printouts/` - Printable class forms
- `contacts/` - Family contact lists (computed email audiences for Gmail)

#### `/libs/angular/classes/class-management/`
Admin class management (create, edit, list):
- `components/class-form/` - Class creation/editing form
- `components/class-list/` - Admin class list with view dialog
- `components/unit-selector/` - Unit selection component with path columns
- `class-management-routes.ts` - Routes for `/admin/classes/management/*`

#### `/libs/angular/units/` (`@sol/angular/units`)
A student's learning path, drawn as an oak (epic #341): a limb for each path, a branch for each skill group, a leaf for each unit.
- `components/student-units-page.component.ts` - Page at `/students/:linkId/units`, opened from a family's private link without signing in. Linked from Account → Students
- `components/student-oak.component.ts` - The oak and the words beside it
- `components/student-oak-preview.component.ts` - The oak at a glance, on Account → Students, inside `@defer`
- `curriculum-loader.ts`, `utilities/ready-units.ts` - Which units a class would teach a student next. The new enrollment imports this library only when a child has learned something (`unit-readiness.ts`), so other families don't download the drawing
- `utilities/student-oak.ts` - Pure builder: what a student has learned, is ready for, and where that sits on the oak
- `utilities/curriculum.ts` - How unit names and descriptions are shown. The website's theme follows the same rules
- `drawing/oak-drawing.js` - Generated. The drawing's source is in the website's repository, `tools/paths-tree`; its `portal.mjs` writes this file. A new unit gets a leaf on its own

#### `/libs/angular/admin/dashboard/` (`@sol/angular/admin/dashboard`)

- The staff home at `/admin`: today's classes and rosters, what needs attention, the next six days, how full classes are and new enrollments. Between semesters, sign-ups come first
- `dashboard-view.ts` decides what each card says, from plain data and a given day, so it's tested without a page. "Needs attention" is worked out each time, so an item goes away once it's fixed
- Days come from what staff typed as a class's weekday, read by `meetingDays` in `@sol/classes/domain`. A class whose days can't be read is listed under "Needs attention" instead of silently missing
- Allergies show as a count until someone opens the roster, and a roster that fails to load says so
- `invite-families.component.ts` - Page at `/admin/invite/:semesterId`, opened from "Few sign-ups": who to invite and an email to send from Gmail. `needsFamilies` in `staff-class.ts` picks the classes for both. The `invitations` function finds the families and remembers what was sent and who asked not to be invited. It also says why each family is on the list and which classes fit, so birth dates never reach the page. Families give no grade: `possibleGrades` in `@sol/classes/domain` works out a range from the birth date. The portal never sends it, because its mail queue is for receipts
- `outreach-tasks.ts` - The Reaching families card: what staff do through the year, worked out from today's date, open semesters, classes and what's marked done. Dates of classes are never copied here. Fall and spring classes below their minimum get a planned invitation here, not a warning, since most fill in the last week

#### `/libs/angular/admin/planner/` (`@sol/angular/admin/planner`)

- Page at `/admin/two-year-map`: which units each path taught in the past two years, and what's planned for the next two. The first page of the semester planner
- `two-year-map.ts` decides what each square says, from plain data, so it's tested without a page
- The plan is one document, `config/unitPlan`, read and changed by `unitPlan`. A semester nobody has changed repeats the one two years before it. That rule is in `unit-plan.ts` in `@sol/classes/domain`, so the page and the function share it
- Page at `/admin/ask-teachers`: staff see who needs each unit, choose which to ask about, and write down what each teacher says. Admins only, since it names students. `ask-teachers.ts` works out who needs what in the browser; `teacher_asks/{semesterId}` holds only unit IDs and teachers' answers
- Page at `/admin/semester-draft`: staff keep several drafts of a semester and pick one. `semester-draft.ts` works out who each class helps in the browser, so `semester_drafts/{semesterId}` names no students. Each save sends one `DraftChange`, which `changeDrafts` in `@sol/classes/domain` applies on the page and again in a transaction, so two admins' changes to different things both stay. `planning-table.component.ts` is a second view of the same draft, so it holds nothing of its own. `makeDraftClasses` turns agreed classes in the picked draft into unpublished ones, using `newClassDocument` from `createClass`. It writes each class and its `madeId` on the draft in one transaction, so a second press or a retry can't make it twice, and a copied draft keeps the `madeId`. After that neither changes the other

#### `/libs/angular/admin/units/` (`@sol/angular/admin/units`)

- Page at `/admin/units` where staff record the units a student has completed
- `mark-class.component.ts` - Marks what a class taught for everyone in it. Uses `changeCompletedUnits`, which only adds or removes the units named, so Undo takes back exactly what was added
- `close-to-finishing.ts` - Who has a few units left on a path (#502). `allCompletedUnits` answers for every student at once. It counts with `pathProgress` from `@sol/classes/domain`, as the oak and Invite Families do, so they can't disagree. A unit that's also one of a "choose one" counts only as the choice
- `past-classes.component.ts` - Page at `/admin/units/past`, for catching up on classes that ended without units chosen or marked. `past-classes.ts` decides what's listed and `suggest-units.ts` guesses what a class taught. Staff confirm everything. `setClassUnits` only fills in a class with no units; the class form changes the rest
- `suggested-for-student.ts` - Units a student's past classes taught that nobody has answered for them. "Learned it" uses `changeCompletedUnits`. "Didn't learn it" uses `setUnitsNotLearned`, which keeps the answer on the class (`units_not_learned`, student ids by unit), so a later class can suggest the unit again
- A class stores `units_marked_on`, the day staff finished marking it, because a completion has no date or class. The dashboard's `unmarked-units.ts` reads it. `teaches_no_units` means staff said so, which isn't the same as no units chosen
- `progress.ts` - What changed is worked out by comparing what's saved with what's on screen, so nothing tracks each click. Saving replaces the student's whole list, so it always sends everything that was loaded
- A give-back elective is stored with its path's name (`paths/Scout`), not its ID. The student portal reads it that way too

#### `/libs/angular/slingshot/` (`@sol/angular/slingshot`)

- App at `/slingshot`, open to anyone: teens plan, film and export a one-minute video for the National Geographic Slingshot Challenge. Everything they write, film or record stays on their phone, so nothing on a student's screens may call the server or report content
- `content/` - The ideas (each with a sourced fact, checked YouTube videos and, in `neighbors.ts`, real people nearby who are the reason it is listed; an idea without one fails the test), layouts, questions and the judges' criteria. An idea's picture is a real photo printed in dots (`src/assets/ideas/<id>.webp`, credited in `idea-photos.ts`, made by `tools/slingshot-topics/print.py`), or `<id>.svg`, a drawing, until it has one
- Free clips: `content/clips.ts` lists public domain clips. The files are in each project's storage under `slingshot/clips/`, not in Git (`tools/slingshot-clips/README.md`)
- Effects: `content/effects.ts` lists them, `movie/effects.ts` draws the ones inside a scene, `movie/cuts.ts` the changes between scenes (over the start of the next scene, so the length stays the same), and `movie/effect-sounds.ts` makes their sounds. Only the student's own picture and simple shapes, never illustrations
- `/slingshot/:id/begin` - Comes between choosing a topic and the four questions, so students learn about the topic and look for it nearby first. `stageLink` leads there until the first answer
- `movie/` - The engine, plain TypeScript: saving, recording, captions, playing, and making the MP4 in the browser with `mediabunny`. Its interface is in `movie/README.md`
- `/slingshot/group` - For teachers and group leaders, never students. The only page here that calls the server: `registerSlingshotGroup` adds the answers to the school's Google Form, and on dev or in the emulator it sends nothing. If staff replace a question in that form, update `send-to-form.ts`
- Sound: `movie/mixing.ts` plans one track from loudness measured on the phone, and `Project.levels` only moves it up or down from there. Never fix a volume in a screen
- Music: `src/assets/music.json` lists real recordings under CC BY 4.0, made by `tools/slingshot-music/build-list.mjs`. Phones fetch a song from the Internet Archive only after a tap, and `musicCredit` puts the credit on the end card. No music made with AI: National Geographic recommends avoiding it
- `listen/` - Works out when each word of the script is said, so captions follow the voice. Runs a small speech model in a worker, only when the student asks. The model and its runtime are committed in `src/listen/`, made by `tools/slingshot-listen/prepare.py`. Run that again after upgrading `onnxruntime-web`; a test fails until you do
- A new video clip has `needsReview` until the student chose which part to use and what is heard from it. Until then Film isn't done
- A new kind of saved recording has to be added to `mediaKeys`, `findUnused` and `packDraft`, or it's deleted after a day or lost when moving phones
- `movie/draft-file.ts` - A draft as a zip, to carry on with on another phone. The file can come from anyone, so opening one takes only known fields from it
- `state/` and `screens/` - The store and one component per step. It borrows the website's colors, logo and button shape, led by the logo's blue, but has bolder type, so it doesn't use Angular Material. `/slingshot/topics` shows the topics without starting a video
- `offline/` and `apps/enrollment-portal/src/slingshot/` - The service worker, which lets the pages open without a signal in the browser. There's no manifest on purpose, so phones don't offer to install it. The worker answers only for `/slingshot`; see Development Workflow
- The student makes the video and the app is a set of tools, so its text never says we do it for them, and it never writes their words: the challenge asks entrants to avoid AI-made scripts, images and video

#### `/libs/angular/data-grid/` (`@sol/angular/data-grid`)
The spreadsheet-like table staff pages share: select, copy to Google Sheets, sort, download. See [Staff Tables](./angular-patterns.md#staff-tables).

#### `/libs/angular/request/`
HTTP request utilities:
- `requested.type.ts` - Requested<T> type for async states
- `requested-operators.utility.ts` - RxJS operators for Requested<T>
- `requested.utility.ts` - Type guards and helpers

### TypeScript Libraries (`/libs/ts`)

Framework-agnostic, pure TypeScript libraries:

#### `/libs/ts/payments/domain/`
Payment domain types (used by both frontend and backend):
- `payment.dbo.ts` - Base payment database object interface
- `payment.factory.ts` - PaymentFactory interface
- `payment-email.strategy.ts` - PaymentEmailStrategy interface
- `payment-request.ts` - Request types (ServicePaymentRequest, DonationRequest)
- `payment-result.ts` - PaymentResult type

#### `/libs/ts/classes/class-pages/`
Public class pages at `/our-classes`, as plain HTML that search engines can read. `respond.ts` turns an address and the published classes into a page and reads no database, so the preview, the tests and the `classPages` Cloud Function share it. See its `README.md`.

### Firebase Libraries (`/libs/firebase`)

#### `/libs/firebase/payments/`
Shared payment processing infrastructure:
- `payment.repository.ts` - CRUD for payments collection
- `payment-handler.ts` - Template method for payment processing
- `factories/` - ServicePaymentFactory, DonationFactory
- `handlers/` - ServicePaymentHandler, DonationHandler
- `email-strategies/` - Email generation strategies

#### `/libs/firebase/enrollment-functions/`
Cloud Functions organized by feature:

```
enrollment-functions/
├── donate/
│   └── src/lib/donate.ts       # Donation function (uses DonationHandler)
├── payment/
│   └── src/lib/payment.ts      # Service payment function (uses ServicePaymentHandler)
├── payment-token/
│   └── src/lib/payment-token.ts
├── class-admin/                # Admin class management functions
│   └── src/lib/
│       ├── create-class.ts     # Create a class in a semester
│       ├── update-class.ts     # Update existing class
│       ├── get-class-for-edit.ts  # Fetch class for editing
│       ├── get-instructors.ts  # Fetch teachers for dropdown
│       ├── get-classes-for-admin.ts  # List all classes (including drafts)
│       └── create-semester.ts  # Create a new semester
├── full-units-and-paths/       # Fetch all paths and units for standard classes
├── get-age-group-units/        # Fetch units for Mallards/Mapaches age groups
├── enroll/
└── [other functions...]
```

**IMPORTANT**: Each function MUST be in its own library with its own `project.json`. This enables `nx affected` to deploy only changed functions. See `/ai/firebase-patterns.md` for details.

#### `/libs/firebase/config/`
Configuration management:
- `server/` - Server-side config (secrets, environment)
- `client/` - Client-side config

#### `/libs/firebase/functions-api/`
Angular service for calling Cloud Functions:
- `services/functions.service.ts` - FirebaseFunctionsService

### Shared Utilities (`/libs/`)

#### `/libs/form/validity/`
Form validation components and utilities.

## Import Paths

The monorepo uses path mapping in `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "paths": {
      "@sol/angular/request": ["libs/angular/request/src/index.ts"],
      "@sol/firebase/functions-api": ["libs/firebase/functions-api/src/index.ts"],
      "@sol/payments/braintree-client": ["libs/angular/braintree-client/src/index.ts"],
      "@sol/payments/domain": ["libs/ts/payments/domain/src/index.ts"],
      "@sol/firebase/payments": ["libs/firebase/payments/src/index.ts"],
      "@sol/firebase/enrollment-functions/donate": [
        "libs/firebase/enrollment-functions/donate/src/index.ts"
      ],
      "@sol/firebase/enrollment-functions/payment": [
        "libs/firebase/enrollment-functions/payment/src/index.ts"
      ]
    }
  }
}
```

**Pattern**: All library imports use `@sol/` prefix.

## Nx Project Configuration

Since Nx 24, most targets are **inferred by plugins** registered in `nx.json` (`plugins`), not declared in `project.json`. Run `npx nx show project <name> --json` (or `--web`) to see a project's full target list.

- **`test`**: `@nx/jest/plugin` adds it to every project with a `jest.config.ts` (runs `jest` in the project root). Shared options, such as `passWithNoTests` and the `ci` configuration, live in `nx.json` → `targetDefaults.test`.
- **`lint`**: `@nx/eslint/plugin` with `targetName: "lint"` adds it only to the projects in that plugin entry's `include` list (runs `eslint .` in the project root). **When you add a project that should be linted in CI (`nx affected -t lint`), add its folder to that `include` list.** A second `@nx/eslint/plugin` entry adds `eslint:lint` to every project with an ESLint config, but CI doesn't run it.
- **Next.js apps (`docs`, `student-portal`)**: `@nx/next/plugin` infers `build` (`next build`), `serve` (`next dev`), `start` and `serve-static`. `next.config.*` is a plain Next config (no `withNx`), and the build output goes to `apps/<app>/.next`.
- **Still declared in `project.json`**: the Angular builders (`enrollment-portal` build/serve/extract-i18n), Storybook, `functions:build` (`@nx/esbuild:esbuild`), the three `@nx/js:tsc` builds, and `nx:run-commands` targets such as `docs:build-pages` and `functions-integration-tests:test-with-emulators`.

Function libraries declare no targets at all; see `libs/firebase/enrollment-functions/get-age-group-units/project.json`.

## Dependency Graph

```
enrollment-portal (app)
  ↓
├─→ @sol/angular/classes/class-enrollment
│     ↓
│   └─→ @sol/payments/braintree-client
│         ↓
│       └─→ @sol/firebase/functions-api
│
├─→ @sol/angular/auth/user
│     ↓
│   └─→ @sol/firebase/functions-api
│
└─→ @sol/angular/request


functions (app)
  ↓
└─→ @sol/firebase/enrollment-functions
      ↓
    ├─→ @sol/firebase/config/server
    └─→ @sol/firebase/functions (utilities)
```

## Build Process

### Development

```bash
# Serve enrollment portal
npx nx run enrollment-portal:serve:development

# Run Firebase functions
npx nx run functions:serve:development

# Or run Firebase emulators (alternative)
firebase emulators:start
```

### Production

```bash
# Build all affected projects
nx affected:build

# Deploy functions
firebase deploy --only functions

# Deploy hosting
firebase deploy --only hosting
```

## File Naming Conventions

### Components

```
feature-name.component.ts
feature-name.component.html
feature-name.component.scss
feature-name.component.spec.ts
```

### Services

```
service-name.service.ts
service-name.service.spec.ts
```

### Stores (NgRx ComponentStore)

```
feature-name.store.ts
```

### Database Objects

```
entity-name.dbo.ts
```

### Repositories

```
entity-name.repository.ts
```

## Module Organization

### Standalone Components

The codebase uses Angular standalone components (no NgModules):

```typescript
@Component({
    selector: 'sol-donate-full',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        PaymentCollectorComponent,
        ButtonModule,
        // ... other imports
    ],
    templateUrl: './donate-full.component.html',
})
export class DonateFullComponent { }
```

### Routing

Routes defined in `app-routes.ts`:

```typescript
export const appRoutes: Route[] = [
    {
        path: '',
        loadComponent: () =>
            import('@sol/angular/admin/dashboard').then(
                (m) => m.DashboardComponent
            ),
    },
    {
        path: 'donate',
        loadComponent: () =>
            import('./donate-full.component').then(
                (m) => m.DonateFullComponent
            ),
    },
];
```

**Pattern**: Use lazy loading with `loadComponent` for all routes.

## Testing Structure

### Unit Tests

Located alongside source files with `.spec.ts` suffix:

```
donate-full.component.ts
donate-full.component.spec.ts
```

### Test Configuration

- `jest.config.ts` - Root Jest configuration
- `jest.preset.js` - Shared test presets
- Each library has its own `jest.config.ts`

### Running Tests

```bash
# Test all
nx test

# Test specific project
nx test firebase-enrollment-functions-donate

# Test affected
nx affected:test
```

## Asset Management

### Public Assets

Located in `/public/`:
- Images
- Fonts
- Static files

Reference in templates:
```html
<img src="/assets/logo.png" alt="Logo">
```

### Component Assets

Component-specific assets in `src/assets/`:
```
apps/enrollment-portal/src/assets/
├── images/
├── icons/
└── styles/
```

## Configuration Files

### TypeScript

- `tsconfig.base.json` - Base TS config with path mappings
- `tsconfig.json` - Root TS config
- Each project has its own `tsconfig.lib.json` or `tsconfig.app.json`

### Linting

- `eslint.config.mjs` - ESLint 9 flat config: the root file holds shared rules; each project's own `eslint.config.mjs` spreads it and adds project rules
- `lint-staged.config.js` - Pre-commit linting

### Formatting

- `.prettierrc` - Prettier configuration
- `.prettierignore` - Files to skip formatting

### Firebase

- `firebase.json` - Firebase project configuration
- `firestore.rules` - Firestore security rules
- `firestore.indexes.json` - Firestore indexes
- `storage.rules` - Storage security rules
- `.firebaserc` - Firebase project aliases

## Best Practices

### 1. Library Boundaries

- Keep libraries focused on single domain/feature
- Don't create circular dependencies
- Use `tags` in `project.json` to enforce boundaries

### 2. Shared Code

- Extract common utilities to shared libraries
- Don't duplicate code across apps/libs
- Use dependency injection for cross-cutting concerns

### 3. Path Mappings

- Always use `@sol/*` imports, never relative paths across library boundaries
- Update `tsconfig.base.json` when adding new libraries

### 4. Build Optimization

- Use `nx affected` commands to build only changed code
- Enable caching in `nx.json` for faster builds
- Use lazy loading for all routes

### 5. Monorepo Hygiene

- Run `nx graph` to visualize dependencies
- Use `nx lint` to catch issues early
- Keep `package.json` dependencies centralized
