# Angular Patterns

This document describes the Angular patterns and conventions used in the Mountain SOL platform codebase.

## Signal-Based State Management

The codebase uses Angular signals for reactive state management instead of RxJS observables where possible.

### Signal Types

#### `signal<T>`
Standard mutable signal for component state.

**Example**: `apps/enrollment-portal/src/app/donate-full.component.ts` (`donationAmount`)

#### `computed<T>`
Derived state that automatically updates when dependencies change.

**Key Pattern**: Return `undefined` from computed signals when dependent data is still loading. This allows templates to wait for defined state before rendering.

**Examples**:
- `apps/enrollment-portal/src/app/donate-full.component.ts` (isLoggedIn with undefined handling)
- `apps/enrollment-portal/src/app/donate-full.component.ts` (messages derived from donationResult)
- `apps/enrollment-portal/src/app/donate-full.component.ts` (transactionId)

#### `linkedSignal<T>`
A signal that can be both derived from other signals AND mutated directly.

**Example**: `apps/enrollment-portal/src/app/donate-full.component.ts` (donorEmail)

Use when you need a default value from reactive state but also allow manual override.

### Converting Observables to Signals

Use `toSignal()` from `@angular/core/rxjs-interop`.

**Example**: `apps/enrollment-portal/src/app/donate-full.component.ts` (`user`)

This subscribes to the observable and converts emissions to signal updates, with automatic cleanup on component destruction.

### Avoiding Subscription Leaks

**Bad Pattern**: Manual subscription in constructor without cleanup

**Good Pattern**: Use `toSignal()` with `computed()`

**Reference**: See the pattern in `apps/enrollment-portal/src/app/donate-full.component.ts` (`user`, `isLoggedIn`)

## Change Detection (Angular 22)

Angular 22 made `OnPush` the default for components that don't set `changeDetection`. The upgrade migration pinned the components that relied on the old default to `ChangeDetectionStrategy.Eager` to keep their behaviour; treat those as legacy. New components should be `OnPush` (the default) and drive the template from signals. angular-eslint 22's `prefer-on-push-component-change-detection` is switched off via `onPushNotYetRequired` in the root `eslint.config.mjs` until the `Eager` components are converted; remove that export when they are.

Templates: `?.` now returns `undefined` (TypeScript semantics) instead of `null`. The migration wrapped the few bindings that depended on `null` in `$safeNavigationMigration(...)`; when touching one, fix the input type to accept `undefined` and drop the wrapper.

## State Machines for Async Operations

Use discriminated unions to represent async operation states declaratively.

**Example**: `apps/enrollment-portal/src/app/donate-full.component.ts` (donationResult signal)

**Benefits**:
- Single source of truth for operation state
- No timing bugs (messages can't be out of sync with success state)
- Type-safe access to state-specific data (e.g., `transactionId` only exists when `status === 'success'`)

**Usage in processDonation()**: `apps/enrollment-portal/src/app/donate-full.component.ts` (`donate`)

## Firebase SDK Access

The app uses the modular `firebase` SDK directly; there is no `@angular/fire`.
`provideFirebase(getSolApp, { authEmulatorUrl })` (`libs/angular/firebase/adapter/src/lib/firebase-angular-adapter.ts:30-51`, called in `apps/enrollment-portal/src/main.ts`) provides the `FIREBASE_APP`, `FIREBASE_AUTH` and `FIREBASE_FUNCTIONS` tokens. Feature code should inject the higher-level `FIRE_AUTH` / `FIRE_FUNCTIONS` / `FIRE_CONFIG_INSTANCE` wrappers (or `MountainSolApiService`) rather than the raw instances, so specs can mock them (see `libs/angular/auth/login/src/lib/components/login.component.spec.ts`). `FIRE_AUTH.user()` emits on sign-in, sign-out and token refresh (`onIdTokenChanged`). Streams derived from it must map the signed-out `null` to a value rather than `filter` it out, or a `toSignal` consumer keeps the previous user's state until reload — see `UserService.getRoles()` (`libs/angular/auth/user/src/lib/services/user.service.ts:22-35`), which emits `[]` when signed out so the header's admin menu and `adminGuard` reset.

## Firebase Functions Integration

### MountainSolApiService (Preferred)

The preferred way to call Firebase functions is via `MountainSolApiService`, which provides typed, declarative function calls.

**Service location**: `libs/angular/firebase/api/src/lib/services/mountain-sol-api.service.ts`

**Import**: `import { MountainSolApiService } from '@sol/angular/firebase/api';`

**Usage**:
```typescript
readonly #api = inject(MountainSolApiService);

this.#api.createClass({ semesterId: '...', name: 'Math 101' })
    .subscribe(response => console.log(response.classId));
```

**Key benefits**:
- Types imported from `@sol/ts/firebase/api-types` (no backend dependencies)
- Functions declared once with types in the service
- Automatically applies `RequestedOperatorsUtility.ignoreAllStatesButLoaded()`

**Adding new functions**: See `libs/angular/firebase/api/src/lib/services/mountain-sol-api.service.ts` for pattern.

**declareFunction utility**: `libs/angular/request/src/lib/utilities/declare-function.utility.ts`

### Low-Level: FirebaseFunctionsService

For cases not covered by `MountainSolApiService`, use the lower-level service.

**Service implementation**: `libs/firebase/functions-api/src/lib/services/functions.service.ts:16-26`

**Key points**:
- `.call()` returns `Observable<Requested<T>>` which emits `Loading`, then data or `Error`
- Use `RequestedOperatorsUtility.ignoreAllStatesButLoaded()` to filter out loading/error states

**Operator implementation**: `libs/angular/request/src/lib/utilities/requested-operators.utility.ts:6-8`

## Subscription-Free Patterns: rxResource and rxMethod

This codebase avoids manual `subscribe()` calls by using two key patterns:
- **`rxResource`** - Declarative data loading tied to component lifecycle
- **`rxMethod`** - Reactive side effects triggered by signal changes

Both patterns handle subscription management automatically, eliminating memory leaks and cleanup boilerplate.

### rxResource: Declarative Data Loading

**Import**: `import { rxResource } from '@angular/core/rxjs-interop';`

Use `rxResource` when you need to:
- Load data on component initialization
- Reload data when parameters change
- Access loading/error/success states in templates

#### Basic Usage (No Parameters)

```typescript
readonly semesters = rxResource({
    stream: () =>
        this.#semesterService
            .getAllSemesters()
            .pipe(RequestedOperatorsUtility.ignoreAllStatesButLoaded()),
});
```

**Reference**: `libs/angular/admin/class-printouts/src/lib/components/class-printouts-component/class-printouts.component.ts:58-63`

#### Parameterized Loading (Auto-Refetch)

When `params` references a signal, rxResource automatically refetches when that signal changes:

```typescript
readonly selectedSemester = linkedSignal(() => this.semesters.value()?.[0]?.id ?? '');

readonly classRows = rxResource({
    params: () => this.selectedSemester(),
    stream: ({ params: selectedSemester }) =>
        this.#classService
            .getClassesBySemester(selectedSemester)
            .pipe(
                RequestedOperatorsUtility.ignoreAllStatesButLoaded(),
                map((data) => this.#transformData(data))
            ),
});
```

**Reference**: `libs/angular/admin/class-printouts/src/lib/components/class-printouts-component/class-printouts.component.ts:69-83`

#### Accessing rxResource Data

In templates - use `.value()` and `.status()`:

```html
@switch (studentsResource.status()) {
    @case ('loading') { <loading-skeleton /> }
    @case ('error') { <error-state (retry)="studentsResource.reload()" /> }
    @default {
        @for (item of studentsResource.value(); track item.id) {
            <item-card [item]="item" />
        }
    }
}
```

In component code - use with `computed()`:

```typescript
readonly sizeCounts = computed(() => {
    const students = this.students.value();
    if (!students) return undefined;
    return sizes.map((size) => ({ size, count: this.getCount(size, students) }));
});
```

**Reference**: `apps/enrollment-portal/src/app/tshirts-component/tshirts.component.ts:64-71`

**Available ResourceRef methods**:
- `.value()` - The loaded data (T | undefined)
- `.status()` - 'idle' | 'loading' | 'error' | 'success'
- `.error()` - Error details if status is 'error'
- `.reload()` - Manually trigger a reload

**Full example**: `libs/angular/account/src/lib/components/students/account-students.component.ts`

#### Gotcha: only `undefined` skips the request

`rxResource` skips loading when `params` returns `undefined` — **not** when it
returns a falsy value. An empty string, `0`, or `null` are all defined, so the
request fires with them.

This bites whenever a param comes from a `linkedSignal` that defaults to `''`
while its source list loads: the resource fires immediately with the empty
value, and a path built from it (`semesters//classes`) is rejected by Firestore,
leaving the dependent picker empty rather than merely late. It only shows up on
slow connections, which is why it can pass locally and fail in CI.

Guard the falsy case explicitly rather than relying on the value being skipped:

```ts
params: () => {
    const semesterId = this.semesterId();
    return this.kind() === 'class' && semesterId ? semesterId : undefined;
},
```

**Reference**: `libs/angular/admin/contacts/src/lib/components/contact-audiences.component.ts`

---

#### Showing a problem instead of loading forever

`declareFunction` drops failures, so the resource stays loading. When a page must say that something went wrong, such as a bad private link, load with `requestOrThrow` and show `resource.error()` with a button that calls `reload()`.

**Example**: `libs/angular/units/src/lib/components/student-units-page.component.ts`

### rxMethod: Reactive Side Effects

**Import**: `import { rxMethod } from '@ngrx/signals/rxjs-interop';`

Use `rxMethod` when you need to:
- Trigger side effects (dialogs, API calls) in response to signal changes
- Handle user actions that require async operations
- Replace imperative subscribe() calls with declarative pipelines

#### Pattern: Signal-Driven Side Effects

Instead of subscribing to events, set a signal and let rxMethod react:

```typescript
// 1. Signal to trigger the effect
readonly rowOfEmailsBeingCopied = signal<ClassPrintoutRow | undefined>(undefined);

// 2. rxMethod that reacts to signal changes
readonly #copyClassEmailsFor = rxMethod<ClassPrintoutRow | undefined>(
    pipe(
        filter((row): row is ClassPrintoutRow => !!row),
        switchMap((row) =>
            this.#emailService.getClassEmails({ classId: row.id }).pipe(
                tap((emails) => this.#dialog.open(EmailsDialog, { data: { emails } })),
                tap(() => this.rowOfEmailsBeingCopied.set(undefined))
            )
        )
    )
);

// 3. Connect signal to rxMethod in ngOnInit
ngOnInit() {
    this.#copyClassEmailsFor(this.rowOfEmailsBeingCopied);
}

// 4. User action just sets the signal
copyEmailsClick(row: ClassPrintoutRow) {
    this.rowOfEmailsBeingCopied.set(row);
}
```

**Reference**: `libs/angular/admin/class-printouts/src/lib/components/class-printouts-component/class-printouts.component.ts:85-107`

#### Simpler Example: Opening a Dialog

```typescript
readonly studentBeingViewed = signal<StudentTableRow | undefined>(undefined);

readonly #viewStudentInfo = rxMethod<StudentTableRow | undefined>(
    pipe(
        switchMap((student) => {
            if (!student) return [];
            this.#dialog.open(StudentInfoDialog, { data: { studentId: student.id } });
            this.studentBeingViewed.set(undefined);
            return [];
        })
    )
);

ngOnInit() {
    this.#viewStudentInfo(this.studentBeingViewed);
}

viewInfoClick(student: StudentTableRow) {
    this.studentBeingViewed.set(student);
}
```

**Reference**: `libs/angular/admin/students/src/lib/sol-angular-admin-students/student-info-table.component.ts:43-73`

#### Key rxMethod Concepts

1. **Generator function**: Takes `source$: Observable<Input>` and returns `Observable<unknown>`
2. **Input types**: Accepts `Input | Signal<Input> | Observable<Input>`
3. **Auto-cleanup**: Destroys subscription when component is destroyed
4. **Operator pipeline**: Use standard RxJS operators (filter, switchMap, tap, etc.)

---

### Comparison: Before and After

#### Before (Manual Subscribe)

```typescript
// BAD: Manual subscription with cleanup boilerplate
private destroy$ = new Subject<void>();

ngOnInit() {
    this.selectedSemester$.pipe(
        switchMap(semester => this.api.getClasses(semester)),
        takeUntil(this.destroy$)
    ).subscribe(classes => {
        this.classes = classes;
    });
}

ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
}

viewStudent(student: Student) {
    this.studentService.getDetails(student.id).subscribe(details => {
        this.dialog.open(StudentDialog, { data: details });
    }); // Memory leak - no cleanup!
}
```

#### After (rxResource + rxMethod)

```typescript
// GOOD: Declarative, auto-managed subscriptions
readonly selectedSemester = linkedSignal(() => this.semesters.value()?.[0]?.id ?? '');

readonly classes = rxResource({
    params: () => this.selectedSemester(),
    stream: ({ params: semester }) => this.api.getClasses(semester),
});

readonly studentBeingViewed = signal<Student | undefined>(undefined);

readonly #viewStudent = rxMethod<Student | undefined>(
    pipe(
        filter((s): s is Student => !!s),
        switchMap(student => this.studentService.getDetails(student.id).pipe(
            tap(details => this.dialog.open(StudentDialog, { data: details })),
            tap(() => this.studentBeingViewed.set(undefined))
        ))
    )
);

ngOnInit() {
    this.#viewStudent(this.studentBeingViewed);
}

viewStudent(student: Student) {
    this.studentBeingViewed.set(student);
}
// No ngOnDestroy needed - cleanup is automatic
```

---

### When to Use Each Pattern

| Pattern | Use When |
|---------|----------|
| `rxResource` | Loading data for display, especially with reactive parameters |
| `rxMethod` | Side effects: dialogs, navigation, API calls triggered by user actions |
| `toSignal()` | Converting a single observable to a signal (one-time setup) |
| `computed()` | Deriving new values from existing signals |

---

### Common Patterns with RequestedOperatorsUtility

Firebase function calls emit loading states. Use `RequestedOperatorsUtility.ignoreAllStatesButLoaded()` to filter:

```typescript
readonly data = rxResource({
    stream: () =>
        this.#functionsApi
            .call<ResponseType>('functionName', params)
            .pipe(RequestedOperatorsUtility.ignoreAllStatesButLoaded()),
});
```

**Operator implementation**: `libs/angular/request/src/lib/utilities/requested-operators.utility.ts:6-8`

## Conditional Rendering with Signals

### Wait for Defined State

When state may be `undefined` during loading, wait before rendering.

**Pattern**: `apps/enrollment-portal/src/app/donate-full.component.ts` (`isLoggedIn`: a computed returning undefined)

**Template usage**: `apps/enrollment-portal/src/app/donate-full.component.html` (`isLoggedIn`)

**Rationale**: Components with `@Input()` properties only read them once in `ngOnInit()`. If the input binding changes after initialization, the component won't update. By waiting for defined state, we ensure the component initializes with the correct value.

**Reference**: `libs/angular/braintree-client/src/lib/components/payment-collector/payment-collector.component.ts:56-62`

## Form Patterns

### Input Masking

There is no mask library. Constrained fields are plain inputs with `maxlength`, plus CSS `text-transform: uppercase` where needed:

**State field (2 uppercase letters)**: `apps/enrollment-portal/src/app/donate-full.component.html` (`donate-state`)

**ZIP field (5 digits)**: `apps/enrollment-portal/src/app/donate-full.component.html` (`donate-zip`)

If a field needs real masking, add a Material-compatible directive (e.g. `ngx-mask`) rather than a component library.

### Validation

Keep validation simple and declarative.

**Example**: `apps/enrollment-portal/src/app/donate-full.component.ts` (`canDonate`)

### No zone.js

The portal runs without `zone.js`: Angular redraws when a signal changes, an event in a template fires, or an `async` pipe emits, and at no other time. A plain field that's changed later, in a promise, timer or subscription, never shows. Keep anything a template shows in a signal. Unit tests run the same way (`setupZonelessTestEnv`), so `whenStable()` doesn't wait for a component's own promises.

### Template-Driven Inputs Feeding `computed()`

`computed()` only tracks signals. If a `computed` reads a plain field that `[(ngModel)]` writes, it evaluates once and never recomputes. A common symptom is a Save button that stays disabled forever. Store form values in signals and bind them with `[ngModel]="x()" (ngModelChange)="x.set($event)"`. For checkbox lists, keep the selection in a `signal<Set<string>>`, bind each box with `[checked]`/`(change)`, and update it immutably. A `type="number"` input emits `null` when it's cleared, so type that signal `number | null`.

**Example**: `libs/angular/classes/class-management/src/lib/components/class-group-list/class-group-form-dialog.component.ts` (spec alongside covers `canSave` turning true)

### Template Accessibility (lint-enforced)

`nx.configs['flat/angular-template']` enables the `@angular-eslint/template/*` a11y rules (label-has-associated-control, click-events-have-key-events, interactive-supports-focus, elements-content, …), and `nx lint` fails on them. Fix the markup rather than disabling:

- **Label + native input**: pair `<label for="x">` with `<input id="x">`. Prefix ids per component (`donate-`, `payment-`) so they stay unique on the page. Example: `apps/enrollment-portal/src/app/payment.component.ts`
- **Label for a custom component** (no native control to point at): make the text a `<span id="…">` and give the component `role="group" aria-labelledby="…"`. Example: Payment Method in `apps/enrollment-portal/src/app/donate.component.ts`
- **Custom control wrapping a native one**: expose an id input and forward it (`inputId` on `sol-markdown-editor`, used by the Description label in `class-form.component.ts`)
- **Read-only "label: value" pairs** aren't form labels; use a styled `<span>` (`class-detail-dialog.component.ts`)
- **Clickable regions**: prefer `<button type="button">` (`image-upload.component.ts` dropzone). Where a button can't hold the content (headings inside), use `role="button" tabindex="0"` plus `(keydown.enter)`/`(keydown.space)` and `aria-expanded` for toggles (`info-panel.component.ts` header)
- **Icon-only/empty buttons** need `[attr.aria-label]` (gradient swatches in `info-panel-editor.component.ts`)

The only disables are on `<div (click)="$event.stopPropagation()">` wrappers inside `mat-menu` panels (class-card, class-row, mobile-menu). mat-menu closes on any click inside its panel, and these wrappers are just there to block that. Use `<!-- eslint-disable-next-line <rules> -- reason -->` directly above the element.

### Long Answer Choices on Phones

A `mat-button-toggle-group` lays options out in one unwrapped row, and an
expansion panel clips whatever doesn't fit, so on a phone a long option can be
impossible to reach. Use `vertical` (plus wrapping label styles) when options
are longer than a word or two.

**Reference**: `libs/angular/classes/class-enrollment/src/lib/components/medical/medical.component.html` and `.css`

Test it with `EnrollmentPage.expectAllOptionsReachable()` / `tapVisibleOption()`,
not Playwright's `click()`, which scrolls clipped containers sideways and hides
the problem (`apps/enrollment-portal-e2e/src/e2e/enrollment-mobile.spec.ts`).

### Resuming a Saved Draft

The enrollment draft stores the existing student as last loaded
(`studentBeforeEdits`) next to the edited copy. On resume the student is
refetched and only the parent's edits are re-applied, so an old draft can't undo
newer details. What the parent did in the current session wins over the draft,
and nothing is autosaved until the draft lookup after sign-in has finished.

**Reference**: `libs/angular/classes/class-enrollment/src/lib/components/enrollment-workflow/resume-draft.ts`

### Signing In

Every place people sign in uses `SignInFormComponent` from `@sol/auth/login`: the main page (`/user/login`, and `/user/create`, which is the same), the current enrollment's Account step, and the new enrollment. The form signs people in; the page around it decides what's next.

- **`SignInService`** is the only place that talks to Firebase Auth to sign in. `describeProblem()` turns its error codes into words
- **Emailed links** open the page in `linkPath`, which shows `FinishSignInFormComponent`. The link can open in another tab or on another device, so where to go next has to be in the address (`next-page.ts` in `@sol/auth/user`), never in memory
- **`next` can hold anything**, because anyone can make a link. `nextPage()` only accepts pages of ours
- **An emailed link removes an old password** if that email was never verified, and so does Google sign-in for a Gmail address. Same account, but the password stops working. This is Firebase's protection against someone else having made the account. So never add a place that only takes a password. **The local emulator does not imitate it**
- **Accounts created by mistake**: when a sign-in has just created an account, we ask "Is this your first time?". Saying no deletes only that brand-new account (`discardNewAccount`). Wait for `signedIn` before going on, not for a user to appear

**Reference**: `libs/angular/auth/login/src/lib/sign-in/`, tested in `apps/enrollment-portal-e2e/src/e2e/main-sign-in.spec.ts`

### The New Enrollment (`/enroll`)

Built next to the older flow, and takes over from it when switched on (epic #399).

- **Switched off by default.** `isOpen` in `config/newEnrollment` turns it on for everyone. `NewEnrollmentAccess` (`@sol/auth/user`) reads it, once a visit
    - Off: only admins get into `/enroll`; everyone else is sent to the older enrollment (`new-enrollment.guard.ts`). Signing in stays open, so emailed links work and admins can get through
    - On: every link to `/classes/enrollment` leads to `/enroll` (`olderEnrollmentGuard`). `?classic` still opens the older one, and so do its addendum pages, the only place to add extras to a class someone already has
    - If the check fails or takes over five seconds, the older one opens. `AppComponent` says "Loading…" until the first page is ready
- **One route per step**, so the back button works and each step can be opened by address: `libs/angular/classes/enroll/src/lib/enroll.routes.ts`
- **`EnrollStore`** is provided on the route and shared by every step. Data loads through `rxResource`; failures reach the resource, so the page can offer another try: `enroll.store.ts`
- **Prices come only from `calculateBasket`.** The client decides what to price, never the amount: `basket.ts`
- **Only class ids and amounts are kept on the device**: `basket-storage.ts`. The one exception is the email a sign-in link was sent to, kept until the link is used
- **Signing in** (`sign-in/`) is the shared form; see [Signing In](#signing-in)
- **Details** (`details/`): questions are data (`family-screens.ts`, `child-screens.ts`, types in `screen.ts`); `answer-form.component.ts` shows any screen. `checkFamily()` and `checkChild()` from `@sol/student/domain` check answers on the page and again on the server, so the rules can't drift apart
- **Unfinished answers** go to the server a moment after typing stops, never on the device, and are forgotten when the screen is saved. `family.store.ts` sends one request at a time, so older answers can't replace newer ones
- **Never guess a health or permission answer.** One that was never given stays blank, and "Same as" a sibling never covers health
- **Two-year review**: children who are due (`isReviewDue`) get "Still correct" or "Change" on every part of the details list. `describeEveryAnswer()` makes those from the questions themselves, so a parent never confirms something they weren't shown. The short summaries (`describeChild`, `describeSection`) leave things out: don't use them for this
- **What's left to do** before paying is worked out once, in `enroll-steps.ts`. The class picker uses it to skip steps that are already done
- **Adding a class later** (`/enroll/add/:child`, the button in confirmation emails) chooses the child and goes to the classes. Someone signed out keeps that in mind through sign-in as `?add=` (`after-sign-in.ts`), which only ever leads to `/enroll/add`
- **Permissions** (`permissions/`): nothing is ticked or typed for the parent, and new wording clears the ticks. `FamilyStore.signature` only counts when it covers every child who's going. Admins edit the wording at `/admin/permissions` (`libs/angular/admin/permissions`)
- **`requestOrThrow()`** from `@sol/angular/request` lets a failed call reach the page. `callFn` and `declareFunction` drop failures, so a page waiting on them waits forever
- **Who takes which class** is asked only when several children are going, and is saved with their progress on the server: `takersOf()` in `pay/order.ts`
- **Paying** (`pay/`): the server prices and charges. `refusals.ts` says what went wrong, whether money moved, and what to do. See [Payment Processing](./payment-processing.md#checkout-for-several-children)
- **"How easy was that?"** (`pay/done.component.ts`) is counted once, when the parent leaves the page, so they can change it. What they write after a low score goes to staff through `sendEnrollmentComment`, never through usage counts
- **When a child's details differ**, show the child's version and ask, defaulting to keeping it. The choice is per section (`alsoUpdate`)
- **Sizes are in px** because the app's root font size is 14px. Text fields need at least 16px or iPhones zoom in. Shared colors and Material sizes are set once on the shell: `shell/enroll-shell.component.css`
- **Browser tests** use `NewEnrollmentPage` and run at 320, 390 and 1280px: `apps/enrollment-portal-e2e/src/e2e/new-enrollment-classes.spec.ts`

### Account Pages (`/account`)

`AccountShellComponent` holds the tabs and Material sizes; pages share `account.css` (`libs/angular/account/src/lib/`). Enrollments shows what each child is in first, then one payment per checkout. `getMyEnrollments` works all of that out on the server (`describe-enrollments.ts`), cancelled enrollments included, so the page never pieces records together. Class wording such as "Tuesdays" and "Mar 2 to May 11" comes from `describe-class.ts` in `@sol/classes/domain`, shared with the new enrollment.

### Staff Pages on Phones

`HeaderComponent` decides how staff get around (`libs/angular/header`): a bottom bar with the pages they open most and a labeled Menu on phones (`staff-bar.component.ts`), an always-open side menu from 1100px, and neither outside staff pages. The menu's areas and who sees each page are listed in `admin-nav-areas.ts`; add new staff pages there. In the side menu an area links to its first page; in the overlay menu it opens in place, because that menu closes when a page opens. Wide tables get cards below 700px, picked with `BreakpointObserver` so only one of the two is on the page: `student-info-table-view.component.ts`, `class-printouts.view.component.ts`. Put safety details first and never past the edge of the screen; `staff.spec.ts` checks that. The logo comes from our own assets, not mountainsol.org.

### Staff Tables

Lists staff filter, copy or export use `sol-data-grid` from `@sol/angular/data-grid` (`libs/angular/data-grid`): Finance, Enrollments, Medic enrollments and T-shirts.

- **The page owns the filters** and passes in `rows`, so copying and Download CSV cover exactly what's shown. `matchesSearch()` searches every column
- **A column's `value` is what gets copied**: plain numbers and dates. Use `solGridCell` to show something else, `solGridActions` for buttons, and `solGridCard` for phones
- **Exported text can't run as a formula**: families type names, so `toTsv`/`toCsv` put an apostrophe before =, +, - or @. Columns marked `money` stay plain numbers
- **Long lists set `rowsAtATime`**: Enrollments draws 100 of about 1,300 rows, then offers more. Copy all, CSV, search and sorting still cover every row
- **`sol-total-chips`** shows totals that filter when clicked
- Short lists that are mostly edit buttons (classes, discounts) stay plain `mat-table`s

**Reference**: `libs/angular/admin/enrollments/src/lib/components/enrollments.component.html`, with its filters in `utilities/enrollment-table.ts`

## Component Communication

### Payment Collector Pattern

Components that collect data emit observables.

**Output definition**: `libs/angular/braintree-client/src/lib/components/payment-collector/payment-collector.component.ts:42-50`

**Parent subscription**: `apps/enrollment-portal/src/app/donate-full.component.ts` (`setPaymentMethod`)

**Template binding**: `apps/enrollment-portal/src/app/donate-full.component.html` (`sol-payment-collector`)

### Signal Inputs with Effects for Reloading

When a child component needs to reload data based on parent input changes, use `input()` with `effect()`:

**Reference**: `libs/angular/classes/class-management/src/lib/components/unit-selector/unit-selector.component.ts:355-389`

Pattern:
```typescript
readonly ageGroup = input<string>('');
private previousAgeGroup = '';

constructor() {
    effect(() => {
        const currentAgeGroup = this.ageGroup();
        if (currentAgeGroup !== this.previousAgeGroup) {
            this.previousAgeGroup = currentAgeGroup;
            this.selectedUnitIds.set([]);
            this.selectionChange.emit([]);
            this.loadUnits();
        }
    });
    this.loadUnits();
}
```

This pattern tracks input changes and triggers side effects (like API calls) when they change.

## Confirmation Dialogs

Use Angular Material `MatDialog` for confirmation prompts.

**Reference**: `libs/angular/classes/class-management/src/lib/components/unit-selector/unit-selector.component.ts:483-493`

Pattern:
```typescript
this.dialog
    .open(UnitLimitWarningDialogComponent)
    .afterClosed()
    .subscribe((confirmed) => {
        if (confirmed) {
            // User confirmed action
        }
    });
```

**Dialog component example**: `libs/angular/classes/class-management/src/lib/components/unit-selector/unit-limit-warning-dialog.component.ts`

Dialog components use:
- `mat-dialog-title` for header
- `mat-dialog-content` for body
- `mat-dialog-actions` for buttons
- `[mat-dialog-close]="value"` to close with a result

## Styling Patterns

### UI Component Libraries

The Angular apps use **Angular Material only** (`@angular/material/*`). PrimeNG has been fully removed; don't reintroduce it or any other component library.

The React student portal (`apps/student-portal`) still uses **PrimeReact** with the Lara theme and PrimeIcons, loaded in `apps/student-portal/app/layout.tsx`. That is separate from the Angular apps and out of scope for these Angular patterns.

**Why Material**: Better long-term support, more comprehensive component set, better accessibility, no breaking styling changes in updates. Reference: https://material.angular.io/components

### Utility Classes

Global utility classes (`flex`, `align-items-center`, `mb-3`, `col-12 md:col-6`, …) use PrimeFlex names, but the PrimeFlex package is gone: each app ships only the rules it uses, in `apps/enrollment-portal/src/utilities.css` and `apps/student-portal/app/utilities.css`. There is no Tailwind, so Tailwind-only names (`items-center`, `rounded`, `max-h-[400px]`) do nothing.

- Prefer component styles for anything new
- To use another PrimeFlex utility, copy its rule from PrimeFlex 3.3.1 into the app's `utilities.css`. Otherwise the class silently does nothing.
- PrimeFlex colour/surface utilities (`text-blue-600`, `surface-card`, `border-round`) read PrimeNG theme variables (`--blue-600`, `--surface-card`, `--border-radius`). The enrollment portal defines none of them, so these classes have no effect there; use design tokens instead.

### Design Tokens

**IMPORTANT**: Use CSS custom properties (design tokens) instead of hardcoded hex/rgb colors.

**Token definitions**: `apps/enrollment-portal/src/design-tokens.scss`

**Available tokens**:
- Brand: `--sol-primary`, `--sol-primary-hover`, `--sol-primary-on` (white text on primary)
- Semantic: `--sol-success`, `--sol-error`, `--sol-warning`, `--sol-info`
- Surfaces: `--sol-surface` (white), `--sol-surface-variant` (#f5f5f5)
- Text: `--sol-on-surface`, `--sol-on-surface-secondary`, `--sol-on-surface-variant`
- Forms: `--sol-input-border`, `--sol-hint-color`, `--sol-input-focus`
- Disabled: `--sol-disabled-bg`, `--sol-disabled-text`
- Shadows: `--sol-shadow-sm`, `--sol-shadow-md`

**Usage**:
```css
.my-element {
    color: var(--sol-on-surface-variant);
    border: 1px solid var(--sol-input-border);
    background: var(--sol-surface-variant);
}
.error { color: var(--sol-error); }
.success { color: var(--sol-primary); }
```

### Inline CSS Budget Limits

The build enforces CSS budget limits on inline component styles:
- **Warning**: 2 KB
- **Error**: 4 KB

If a component's inline styles exceed 4 KB, the build will fail. Strategies to stay under budget:
- Consolidate shared properties (e.g., `.a, .b { display: flex; }`)
- Remove CSS comments
- Remove non-essential styling (hover effects, transitions)
- Use design token vars instead of duplicating color values
- Remove rules that duplicate inherited or default styles

**Reference**: The info-panel-editor component is near the budget limit — be careful when adding styles to `libs/angular/classes/class-management/src/lib/components/info-panel-editor/info-panel-editor.component.ts`.

### A Picture That Stays Pinned While Words Scroll

The student's oak pins its picture with `position: sticky` and moves it from the window's scroll position. Three things make that work:
- The header's side menu wraps every page in elements that scroll, and nothing can pin inside those. `apps/enrollment-portal/src/styles.css` switches them to `overflow: clip` for this page only, with `:has()`.
- The arithmetic lives in pure functions (`oak-camera.ts`), so it's tested without a browser. The component only measures and applies.
- Frame-by-frame changes are written straight to the element's style. Signals change only when the view settles.

Everything in the picture is also in the words, so the picture is `aria-hidden` and its tap targets are out of the tab order.

**Reference**: `libs/angular/units/src/lib/components/student-oak.component.ts`

### Material 3 Theme & Button Color (Known Issue #193)

The M3 theme is configured in `apps/enrollment-portal/src/custom-theme.scss` with `mat.theme()` applied inside `html { }`. This generates high-specificity selectors that override CSS custom property overrides for button colors.

**Current status**: Primary buttons (`mat-raised-button color="primary"`) don't reliably show the brand green. Tracked in GitHub issue #193.

### Markdown Inside List Items

When using `ngx-markdown`'s `<markdown>` component inside `<li>` elements, the rendered `<p>` tag breaks bullet point layout (marker on one line, text on the next).

**Fix**: Apply `display: contents` to the `<markdown>` element and `display: inline; margin: 0` on the inner `<p>`:

```css
.info-card li > markdown { display: contents; }
.info-card li > markdown p { display: inline; margin: 0; }
```

**Reference**: `libs/angular/classes/class-enrollment/src/lib/components/info-panel/info-panel.component.ts:231-238`

### Discriminated Unions in Templates

Angular templates cannot narrow discriminated union types. Accessing `state().message` where `message` only exists on certain variants causes `TS2339`.

**Fix**: Use a `computed()` signal that handles the narrowing in TypeScript:

```typescript
type SaveState =
    | { status: 'idle' }
    | { status: 'saving' }
    | { status: 'error'; message: string };

saveState = signal<SaveState>({ status: 'idle' });

// BAD: {{ saveState().message }} — TS2339 in template
// GOOD: extract with computed
readonly saveErrorMessage = computed(() => {
    const state = this.saveState();
    return state.status === 'error' ? state.message : '';
});
// Template: {{ saveErrorMessage() }}
```

## Best Practices

### 1. Prefer Declarative Over Imperative

**Bad**: Setting messages imperatively in multiple places

**Good**: Compute messages from state machine

**Reference**: Compare the state machine pattern in `apps/enrollment-portal/src/app/donate-full.component.ts` (`donationResult`) with the processing logic in `donate`

### 2. Keep Components Focused

- One responsibility per component
- Extract complex logic to services/stores
- Use ComponentStore (NgRx) for complex component state

**Example**: `libs/angular/braintree-client/src/lib/components/payment-collector/payment-collector.store.ts`

### 3. Type Safety

Always type function call responses.

**Example**: `apps/enrollment-portal/src/app/donate-full.component.ts` (`donate`)

**Error typing example**: `libs/firebase/enrollment-functions/donate/src/lib/donate.ts:91`

### 4. Avoid Over-Engineering

- Don't add features not explicitly requested
- Don't add error handling for impossible scenarios
- Trust internal code - only validate at system boundaries
- Three similar lines > premature abstraction

## Tabs Left Open During a Release

A release replaces every lazy-loaded script, so a tab opened before it can't load a page it hasn't visited. `loadAfterRelease` (`apps/enrollment-portal/src/app/load-after-release.ts`) handles that failed navigation by loading the page from the server, at most once a minute.

- **Anything a family would hate to lose has to survive a reload**: keep it on the server or in storage, not only in a store.
- **Hosting answers a missing script with `index.html`**, so don't give scripts a long cache time: a browser could keep the wrong file.
- **Hosting rules in `firebase.json` win over app routes.** `hosting-rules.spec.ts` checks the pages that share a name with a function.

## Browser Error Reports

When a page breaks in someone's browser, `ErrorReportService` (`libs/angular/error-reports/`) tells the `reportBrowserError` function, which emails david@mountainsol.org. On in dev and production; dev has no email service, so there it only logs.

- **What's reported**: errors Angular or the browser catches (`PortalErrorHandler`), and function calls that broke. Refusals like "class is full" aren't.
- **What's sent**: the cleaned message, the route pattern (`/enroll/child/:childId`), and places in our scripts. The function adds the browser's name.
- **Keep it private**: `cleanErrorMessage` (`libs/ts/firebase/api-types/src/lib/browser-error.types.ts`) takes out quoted text, addresses, emails, numbers and ids, in the browser and again on the server. It can't recognize a name on its own, so **never put what someone typed in an `Error` message**.
- **Limits**: five reports per visit, one email a day per problem, ten emails a day in all, because anyone can call it. Every report is in the function's logs.
- **Not reported**: scripts missing after a release (`loadAfterRelease` handles those), browser extensions, and anything while offline.

## Older Phones

Families keep phones for years, so the portal supports iOS and Safari 15.4 and later. Angular itself supports only the newest versions.

- **Syntax is converted by the build** for the browsers in `apps/enrollment-portal/.browserslistrc`. Keep the old iOS entry when Angular's defaults change.
- **Missing features are not.** Before using a recent browser feature, in TypeScript or CSS, check that iOS 15.4 has it, or do without it. `URL.canParse` and `light-dark()` had both slipped in.
- **Anything older gets a message** built into `index.html`, because it can't read the site's scripts. If the oldest version changes, change that check too.
