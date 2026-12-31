# Payment Processing

This document describes payment processing patterns using Braintree in the Mountain SOL platform.

## Architecture Overview

The payment system has four layers:

1. **Domain Types**: Shared TypeScript interfaces (`@sol/payments/domain`)
2. **Frontend**: our payment form, around Braintree's card boxes (`@sol/payments/braintree-client`)
3. **Backend Processing**: Shared handlers, factories, and strategies (`@sol/firebase/payments`)
4. **Cloud Functions**: Thin function wrappers (`@sol/firebase/enrollment-functions/payment`, `donate`)

**Key Libraries**:
- `libs/ts/payments/domain/` - Domain types (PaymentDbo, factories, strategies)
- `libs/angular/braintree-client/` - Frontend payment collection
- `libs/firebase/payments/` - Backend processing (handlers, repositories, email strategies)
- `libs/firebase/enrollment-functions/payment/` - Service payment Cloud Function
- `libs/firebase/enrollment-functions/donate/` - Donation Cloud Function

## Compositional Architecture

The payment system uses **Strategy**, **Factory**, and **Template Method** patterns for flexibility.

### Pattern Overview

```
Cloud Function (thin wrapper)
    └── PaymentHandler<TRequest> (template method)
            ├── getFactory() → PaymentFactory<TRequest>
            │       ├── validate(request)
            │       ├── createPayment(request) → PaymentDbo
            │       └── getEmailStrategy() → PaymentEmailStrategy
            ├── processTransaction() (shared Braintree logic)
            └── sendConfirmationEmail() (uses strategy)
```

### Domain Types (`@sol/payments/domain`)

**Location**: `libs/ts/payments/domain/src/lib/`

**Key interfaces**:
- `PaymentDbo` - Base payment database object (`payment.dbo.ts`)
- `PaymentFactory<TRequest>` - Factory interface (`payment.factory.ts`)
- `PaymentEmailStrategy` - Email generation strategy (`payment-email.strategy.ts`)
- `ServicePaymentRequest`, `DonationRequest` - Request types (`payment-request.ts`)
- `PaymentResult` - Success/failure result type (`payment-result.ts`)

### Backend Handlers (`@sol/firebase/payments`)

**Location**: `libs/firebase/payments/src/lib/`

**Payment Handler** (Template Method): `payment-handler.ts`
- Abstract `handle()` method defines the processing skeleton
- Concrete handlers implement `getFactory()` to provide type-specific behavior

**Factories**:
- `ServicePaymentFactory` - For service payments (`factories/service-payment.factory.ts`)
- `DonationFactory` - For donations (`factories/donation.factory.ts`)

**Email Strategies**:
- `ServicePaymentEmailStrategy` - No tax language (`email-strategies/service-payment.email-strategy.ts`)
- `DonationEmailStrategy` - Includes 501(c)(3) info (`email-strategies/donation.email-strategy.ts`)

**Repository**: `PaymentRepository` - CRUD for `payments` collection (`payment.repository.ts`)

### Adding New Payment Types

To add a new payment type (e.g., event registration):

1. Add request type to `@sol/payments/domain` (`libs/ts/payments/domain/src/lib/payment-request.ts`)
2. Create factory in `@sol/firebase/payments` (`libs/firebase/payments/src/lib/factories/`)
3. Create email strategy if different from existing (`libs/firebase/payments/src/lib/email-strategies/`)
4. Create handler extending `PaymentHandler` (`libs/firebase/payments/src/lib/handlers/`)
5. Create Cloud Function in `libs/firebase/enrollment-functions/[name]/`
6. Export from `apps/functions/src/functions/index.ts`

## Paying by Check

Hidden on purpose: a family needs a code of the discount type `pay-by-check`, which takes nothing off (`PayByCheckDiscount`). `_priceCheckout` answers with `check` (who to pay, where, due date) when such a code is active and staff have saved `config/checkInstructions`. Only `/enroll` supports it.

- **Stored on the enrollments**, as `check` (`class-enrollment.dbo.ts`). There is no separate record: one check is every enrollment with the same `checkoutId`, and its amount is the sum of their `finalCost`. Nothing has been paid until there's a `check.received`. `transactionId` stays empty.
- **The server decides.** The page sends `isByCheck` only so a card never turns into a check, or the other way around; a mismatch is refused as `priceChanged`.
- **Changes go through `CheckRepository`** (`libs/firebase/classes/class-enrollment-repository/`), in transactions that also refuse while an enrollment is being cancelled.
- **Finance** counts received checks only, on the day received (`fromCheck` in `get-finance-transactions.ts`).
- **Cancelling** never calls Braintree. Before the check arrives they owe less, and no `paidAmount` or `refundedAmount` is written. After, the refund staff gave is recorded. The request says whether the page showed the check as received, and is refused if that changed.
- **Staff page**: `/admin/checks` (`libs/angular/admin/checks/`), calling the `checks` router (`libs/firebase/enrollment-functions/checks/`).

**Tests**: `apps/functions-integration-tests/src/tests/checks.spec.ts`

## Frontend Integration

### Payment Collector Component

`PaymentCollectorComponent` offers a saved card, a new card or Venmo, and gives the page something to charge. It uses the `braintree-web` components: the vault manager, hosted fields and Venmo.

**Component**: `libs/angular/braintree-client/src/lib/components/payment-collector/payment-collector.component.ts`

**Inputs**:
- `anonymous` - a guest: nothing is saved, and no saved cards are shown
- `paymentMethods` - leave `'venmo'` out to offer cards only
- `randomValueThatResetsPaymentCollector` - change it after a payment fails. Payment details work only once, so every page must do this

**Output**: `paymentMethod` gives the nonce, device data, details and `type`, or `undefined` while there's nothing to pay with. `hasDetails()` is true a moment earlier, once a card is filled in.

### Usage Patterns

#### For Logged-In Users (with Vault)

Wait for user state before rendering to ensure correct initialization.

**Pattern**: `apps/enrollment-portal/src/app/payment.component.html` (`sol-payment-collector`)

**Key Points**:
- `anonymous="false"` enables Braintree Vault (saved payment methods)
- Only render when user state is known (not `undefined`)
- The `anonymous` input is read only in `ngOnInit()`, so the component must start with the right value

#### For Anonymous Users

Set `[anonymous]="true"` on the payment collector component.

### Apple Pay and Google Pay

`WalletButtonComponent` (`libs/angular/braintree-client/src/lib/components/wallet-button/`) shows Apple Pay, or Google Pay where there's no Apple Pay, above the collector.

- **Approving the sheet pays.** `[charge]` is a function that charges the total the sheet showed and says if it worked. Apple's sheet waits for it. On a refusal the sheet closes and the page explains, as for a card.
- **Never charge anything but the total passed to `charge`.** The page can change while the sheet is open. `checkout` compares it as `expectedTotal`, and `enrollMedic` as `expectedCost`.
- **Medic classes hold the spot before charging.** `enrollMedic` raises `enrolledCount` in a transaction, then gives the spot back if the payment doesn't go through (`libs/firebase/enrollment-functions/enroll-medic/src/lib/enroll-medic.ts`). Checking first and counting afterwards lets two people pay for the last one.
- **`charge` runs inside the page's own payment code**, so in `/enroll` the checkout id is kept after an unclear answer.
- **What shows it**: Braintree's own settings, sent with the token. With a wallet off in the control panel there's no button. Live Google Pay also needs `googlePayMerchantId` in `sol-firebase-config.ts`.
- **Apple checks the domain** at `/.well-known/apple-developer-merchantid-domain-association`, which `firebase.json` serves from the portal's assets. Each domain must be added in Braintree, not in Apple's developer portal.
- **Paying by check** hides it, and `PayComponent` refuses a sheet that was already open.
- Wallet cards aren't saved. The pages get an anonymous token for them.
- Google Pay cards are called `AndroidPayCard` and `android_pay_card` by Braintree.

### Capturing Payment Data

**Handler example**: `apps/enrollment-portal/src/app/payment.component.ts` (`setPaymentMethod`)

The `type` field indicates payment method:
- `'CreditCard'` - Credit/debit card
- `'VenmoAccount'` - Venmo
- `'PayPalAccount'` - PayPal
- `'ApplePayCard'` - Apple Pay
- `'AndroidPayCard'` - Google Pay

## Inside the Payment Collector

- `payment-collector/braintree-connection.ts` - everything we ask of Braintree: connecting, device data, saved cards, Venmo
- `payment-collector/payment-collector.component.ts` - what's picked, and starting over
- `card-fields/card-fields.component.ts` - the boxes for a new card

**Rules to keep:**

- **Card numbers are only typed in Braintree's frames.** Our code sees a nonce, the brand, the last four digits and the expiration.
- **A new card becomes a nonce as soon as it's all filled in**, so the page's button can turn on. With a ZIP code box it waits until they leave the box, because three digits already count as valid.
- **Saving happens then too**, not when we charge: a signed-in family's card is sent with `vault: true`. The server never asks Braintree to save anything. So a declined card is saved as well.
- **A saved card is never picked for them.** After a failed payment the list is fetched again, for new nonces, and they pick again.
- **Security code and ZIP code** are asked for when Braintree's settings (`challenges`) say so. The sandbox asks for neither.
- **Venmo accounts are never listed**: Venmo wants to be asked each time.
- **Venmo's options depend on the device.** `paymentMethodUsage: 'single_use'` is for computers only (see [Test Venmo](#test-venmo)). `allowNonDefaultBrowsers: false` keeps Venmo to Safari and Chrome on phones, as the notes on the pages say.
- **Coming back from Venmo can load the page again**, with the answer in the address. `returned()` picks it up.
- **No device data, no payment form.** If anything is blocked, or takes over 30 seconds, they're told and can try again.

**Payment Service**: `libs/angular/braintree-client/src/lib/services/payment.service.ts`. With `anonymous=false` it waits for a signed-in user before asking for a token.

## Backend Processing

### Payment Token Generation

**Pattern**: See enrollment functions for payment token generation

**Key logic**:
- Anonymous tokens for guest checkout
- Customer-specific tokens with vault access for logged-in users
- Use `request.auth?.uid` for authenticated user ID

### Payment Processing

Payment processing now uses the shared `PaymentHandler` infrastructure.

**Example Cloud Function**: `libs/firebase/enrollment-functions/payment/src/lib/payment.ts`

The Cloud Function is a thin wrapper:
1. Create Braintree instance with secrets
2. Create handler (e.g., `ServicePaymentHandler`)
3. Call `handler.handle(request)`
4. Return result

**Don't derive payment type from nonce inspection** - Get it from the payment collector on the frontend.

## Payment Types

### Service Payments

**Route**: `/make-payment`
**Component**: `apps/enrollment-portal/src/app/payment.component.ts`
**Cloud Function**: `payment`
**Collection**: `payments`

**Required fields**: name, email, address, purpose, amount, payment method
**Optional fields**: invoice number

### Donations

**Route**: `/make-donation`
**Component**: `apps/enrollment-portal/src/app/donate-full.component.ts`
**Cloud Function**: `donate`
**Collection**: `payments` (with `paymentType: 'donation'`)

**Required fields**: name, email, amount, payment method
**Optional fields**: address, referral source, note

**Venmo donation page**: `/donate-venmo` → `apps/enrollment-portal/src/app/donate.component.ts` → `donateVenmo` function (`donations` collection). Optional field: note.

### Payment Notes → Braintree Custom Fields

The donation note and the service-payment purpose are stored as `purpose` and sent to Braintree in the `note` custom field (max 255 chars), so accounting can see what each payment was for in the Braintree dashboard and reports. The `purpose` custom field carries the payment **category id** (see below). For service payments the invoice number goes in the transaction `orderId`.

Custom fields must be defined in Braintree (Account Settings → Processing Options → Custom Fields, "Store and Pass Back") before code sends them; an undefined custom field makes the sale fail.

- Shared handler: `libs/firebase/payments/src/lib/payment-handler.ts` (`processTransaction`)
- Venmo donation function: `libs/firebase/enrollment-functions/donate-venmo/src/lib/donate-venmo.ts`
- Donor-entered text is escaped with `escapeHtml` (`email-strategies/base-email.styles.ts`) before it goes into receipt HTML.

### Payment Categories

Every payment is tagged with an admin-configurable category, the reporting dimension for finance (epic #375). Categories live in the Firestore `payment_categories` collection and are edited at **Admin → Payment Categories** (`libs/angular/admin/payment-categories/`).

- **Defaults + system ids**: `libs/ts/payments/domain/src/lib/payment-category.ts`. The collection is seeded with these on first read. `donation`, `tuition` and `medical-class` are `system` categories assigned automatically by flows (donation factory, enroll/enroll-addendum, medic factory) and can't be deactivated.
- **Repository**: `libs/firebase/payments/src/lib/payment-category.repository.ts`. Categories are never deleted, because past payments reference them; `saveAll` upserts the whole ordered list.
- **Functions**: `getPaymentCategories` (public; the Make Payment dropdown shows `active && showOnPaymentForm`) and `savePaymentCategories` (admin).
- **Handler**: `PaymentHandler.handle` rejects an unknown or inactive `categoryId` and stores `categoryId` + `categoryName` (name snapshot) on the `payments` doc (`libs/firebase/payments/src/lib/payment-handler.ts`).
- **Braintree**: `customFields.purpose = categoryId` on every sale: service payments, donations (both pages), medic sign-ups and enrollments. This reuses the already-configured `purpose` field, so adding a category needs no Braintree control-panel change.

### Finance Page

**Admin → Finance** (`/admin/finance`, `libs/angular/admin/finance/`) lists money in for a date range, for categorizing in Google Sheets (#377).

- **Access**: `Role.Finance` (`libs/firebase/functions/src/lib/utilities/auth.utility.ts`) is granted only to users with a `finance_users` doc (`{ userId }`); being an admin does not imply it. The route `admin/finance` sits before `admin` in `app-routes.ts` with `financeGuard`, so finance staff don't need to be admins. The admin drawer and dashboard show the Finance link only when `UserService.isFinance()`; finance-only users get no admin drawer, so they reach the page by URL.
- **Data**: `getFinanceTransactions` merges `payments` (completed/refunded), legacy Venmo `donations`, and paid `enrollment` records (enrolled/revoked, `finalCost > 0`) by `timestamp` range (max 400 days). Rows without a stored category are inferred (donation → `donation`, medic → `medical-class`, enrollment → `tuition`), otherwise shown as Uncategorized.
- **Braintree join**: `Braintree.getTransactionStatuses` searches by transaction id for status, payment method, settled refunds, and payer name/email (filling blanks such as Venmo donations). Card enrollments carry no name in Braintree, so their payer falls back to the student's primary contact (`students/{studentId}.primary_first_name`/`primary_last_name`). An id Braintree doesn't know becomes `NOT_IN_BRAINTREE`. `netAmount()` (`@sol/ts/firebase/api-types`) counts `UNCOLLECTED_STATUSES` (voided, declined, not in Braintree…) as $0; totals and the Net column use it. It returns nothing in the mocked emulator (real sandbox data with `BRAINTREE_SANDBOX_IN_EMULATOR=true`); the response's `braintreeStatusLoaded` flag drives a notice.
- **Braintree-only rows (backfill, #378)**: `Braintree.getSalesInRange(from, to)` searches sales by `createdAt` (shared refund/status mapping with `getTransactionStatuses` via `withRefunds`). Sales whose id no portal row has, that are money-in (`MONEY_IN_STATUSES`), and that no `payments`/`donations`/`enrollment` doc references by `transactionId` at any date (`recordedTransactionIds`, `in` queries of 30) become rows with `source: 'braintree'`, id `braintree/<transactionId>`. Category: `customFields.purpose` if it is a category id, legacy `charitable_donation` → `donation`, else Uncategorized. No data is copied into Firestore; the rows are computed per request, so they stay in step with Braintree. Sandbox coverage: `apps/functions-integration-tests/src/sandbox/finance-sandbox.spec.ts`.
- **Re-categorizing**: an empty `categoryId` deletes the override (the menu's "Undo change"). `setTransactionCategory` writes `finance_overrides/<source>__<docId>` (ids may also be `braintree/<transactionId>`) (`FinanceOverrideRepository`), never the payment or enrollment record.
- **Copy/export**: `libs/angular/admin/finance/src/lib/utilities/finance-table.ts` defines the columns. The table is the shared `sol-data-grid` ([Staff Tables](./angular-patterns.md#staff-tables)), which writes TSV/CSV (plain numbers, `yyyy-mm-dd hh:mm` dates, so Sheets parses them). It supports click/drag/Shift-click/arrow-key selection and native Ctrl/⌘+C, plus Copy selection, Copy row, Copy all (with headers) and Download CSV.

### Platform Detection

Some payment methods have platform restrictions.

**iOS detection**: `apps/enrollment-portal/src/app/payment.component.ts` (`isIosButNotSafari`)

Venmo on iOS requires Safari due to browser restrictions.

## Braintree Vault

The vault stores payment methods for reuse by logged-in users.

### Enabling Vault

When generating a customer token, pass user ID to Braintree service.

### Vault Flow

1. User logs in
2. Frontend requests token with `anonymous: false`
3. Backend generates customer-linked token
4. The collector lists their saved cards, each with a Remove button that asks first
5. A new card is saved when it's filled in (see [Inside the Payment Collector](#inside-the-payment-collector))

## Error Handling

### Frontend Errors

Display user-friendly messages using computed signals.

**Pattern**: `apps/enrollment-portal/src/app/payment.component.ts` (`isLoggedIn`)

### Backend Errors

The `PaymentHandler` returns structured results:
- Success: `{ success: true, paymentId, transactionId, amount }`
- Failure: `{ success: false, errors, message }`

**Why a sale was refused**: a gateway rejection (duplicate, fraud risk) or a processor decline carries no validation errors, so `errors` is empty. The reason is on the refused transaction. `paymentRefusal()` (`libs/firebase/braintree/src/lib/braintree.utility.ts`) picks out `status`, `gatewayRejectionReason`, `processorResponseCode` and `processorResponseText`, and each endpoint saves them as `refusal` on the failed record: `payments` (`payment`, `donate`, `enrollMedic`), `donations` (`donateVenmo`), `enrollment` (`enroll`, `enrollAddendum`) and `families/{uid}/checkouts` (`checkout`, beside the `answer` it sends back). Records that failed validation have no `refusal`, because Braintree made no transaction; their messages are in `errors` (`failures` on `enrollment`).

`refusal` is for staff only. Never put it in a function response: telling a payer that a sale looked like fraud helps card testers.

**Common Braintree error types**:
- "Insufficient funds"
- "Credit card declined"
- "Invalid payment method nonce"
- "Gateway rejected: fraud"

### Network Errors

The `FirebaseFunctionsService` handles network errors.

**Usage with operator**: `apps/enrollment-portal/src/app/payment.component.ts` (`pay`)

Network errors are filtered out by `ignoreAllStatesButLoaded()` operator.

## App Check and Attempt Limits

Endpoints that charge a card declare `.takesPayment('functionName', { emailPath })` on the builder. That does two things before the handler runs:

- **App Check** proves the call came from our own site. `paymentToken` has this alone, through `.withAppCheck()`. `APP_CHECK_MODE` in `.env.dev` and `.env.prod` is `off`, `monitor` (log only) or `enforce` (401 without a valid token).
- **Attempt limits**, per hour: 40 per network address and 12 per person (the caller, or the email at `emailPath`). Over the limit gets a 429. Counters are in `payment_attempts`, keyed by hashes. If counting fails, the payment goes through.

**Code**: `app-check.utility.ts` and `payment-limit.utility.ts` in `libs/firebase/functions/src/lib/utilities/`; the browser side is `libs/ts/firebase/firebase-config/src/lib/sol-app-check.ts`.

App Check starts in the browser only when `appCheckSiteKey` is set for that project in `sol-firebase-config.ts` or `sol-firebase-config.dev.ts`. Each project has its own score-only reCAPTCHA Enterprise key (visitors never get a puzzle), limited to the portal's domains. A new portal domain must be added to the key first (`gcloud recaptcha keys update`), or its visitors get no token.

**Before setting `enforce`**: watch the `app_check` log lines until real visitors arrive with `result: "valid"`. Keep dev on `monitor`, because the automated browser tests can't get a token. Some in-app browsers (Facebook, Instagram) can't either, so enforcing turns those visitors away. To undo it, set the mode back to `monitor` and deploy.

Payment screens must handle a failed call, not just a loaded one, or a refused visitor waits forever. See `processDonation` in `apps/enrollment-portal/src/app/donate-full.component.ts`.

## Testing Payments

### Braintree Sandbox

Use test credit card numbers in sandbox:

- **Success**: `4111 1111 1111 1111`
- **Declined**: `4000 0000 0000 0002`
- **Fraud**: `4000 0000 0000 0259`

Any future expiration date and any CVV work in sandbox.

### Test Venmo

Braintree sandbox provides test Venmo accounts.

On a computer, Venmo signs in through a pop-up, which Braintree only prepares when
`paymentMethodUsage` is set. Without it the page is covered by an overlay that can't be
closed. Phones use the Venmo app and leave it unset.

### Integration test tiers

| Tier | What hits Braintree | Where it runs |
|------|---------------------|---------------|
| Hermetic (`functions-integration-tests:test`) | Nothing: in the emulator `Braintree` returns `EMULATOR_MOCK_TRANSACTION`, or a refusal for nonces that start like those in `EMULATOR_REFUSALS` | Every PR (`Firebase Integration Tests`) |
| Sandbox (`functions-integration-tests:test-sandbox`) | The real Braintree sandbox, from the emulator | Every PR with sandbox secrets (`Braintree Sandbox Integration Tests`); skipped on forks |
| Paid enrollment e2e | The real sandbox, through the browser on deployed dev | Post-merge (`E2E_TARGET=dev`) |

The sandbox tier (`apps/functions-integration-tests/src/sandbox/`) calls `payment`, `donate`, `donateVenmo`, `enrollMedic` and the paid path of `enroll` with Braintree's server-side test nonces (`fake-valid-nonce`, `fake-venmo-account-nonce`, `fake-consumed-nonce`) and decline amounts ($2000.00–$2999.99). The `fake-processor-declined-*` nonces only fail card verification, not a sale, so declines use amounts. After each sale it looks the transaction up with `gateway.transaction.find` and asserts amount, status, `customFields` (`purpose`, `note`), `orderId` and customer email. Declines must return 400 (enroll: 200 with `success: false`) and leave the Firestore record `failed`.

- **Switch**: `BRAINTREE_SANDBOX_IN_EMULATOR=true` makes `libs/firebase/braintree/src/lib/braintree.utility.ts` use the sandbox gateway with the non-`_PROD` secrets inside the emulator. It never selects production, even when `BRAINTREE_ENV=PROD`, and it does nothing outside the emulator. Without it the emulator stays mocked.
- **Expected values**: `EXPECTED_PURPOSE` in `src/sandbox/sandbox-env.ts` holds the `customFields.purpose` each endpoint sends: the payment's finance category id (#379), e.g. `donation`, `tuition`, `medical-class`.
- **Amounts**: every PR shares one sandbox merchant, and Braintree rejects a repeat of a recent sale (same amount, payment method and order id) as a duplicate. Sales that should succeed use `saleAmount(base)` from `src/sandbox/sandbox-env.ts`, which varies per run; space bases $30 apart. Decline amounts stay fixed because Braintree gives them meaning.
- **Refused sales**: a gateway rejection has no validation errors, so the endpoints return `errors: []` and save the reason as `refusal` on the failed record (see [Backend Errors](#backend-errors)). The sandbox tier checks this with declines and a deliberate duplicate; `src/tests/payment-refusal.spec.ts` checks six endpoints against the mock, and `checkout.spec.ts` checks `checkout`. `expectSaleAccepted` looks an unexpected refusal up in Braintree and prints its reason.
- **Venmo**: `BRAINTREE_VENMO_PROFILE_ID` (CI: `BRAINTREE_SANDBOX_VENMO_PROFILE_ID`) must be a profile of the sandbox merchant; the production profile id fails with "Venmo Profile ID does not exist".
- **Custom fields**: every key in `customFields` must be defined as **Store and Pass Back** in the *sandbox* Control Panel (Settings → Processing → Custom Fields), separately from production. If a field is missing, the sale fails and the test says so.

Run it locally (needs Java 25 for the emulators). Put the **sandbox** credentials in the non-`_PROD` names in the repo-root `.secret.local` (gitignored). The `_PROD` names can hold any placeholder:

```bash
npx nx run functions-integration-tests:test-sandbox-with-emulators
```

That builds the functions and runs `BRAINTREE_SANDBOX_IN_EMULATOR=true firebase emulators:exec --project=emulator ... "nx run functions-integration-tests:test-sandbox"`. Without the flag or credentials the suite skips itself. CI reads the GitHub secrets `BRAINTREE_SANDBOX_MERCHANT_ID`, `BRAINTREE_SANDBOX_PUBLIC_KEY`, `BRAINTREE_SANDBOX_PRIVATE_KEY` and `BRAINTREE_SANDBOX_VENMO_PROFILE_ID`.

## Security Best Practices

### 1. Never Store Card Data

Only handle payment nonces (one-time tokens), never raw card numbers.

### 2. Use Device Data

Always collect and send device data for fraud detection.

**Collection**: `connect()` in `libs/angular/braintree-client/src/lib/components/payment-collector/braintree-connection.ts`

### 3. Validate Server-Side

All payment validation happens in Cloud Functions via factory `validate()` method.

**Example**: `libs/firebase/payments/src/lib/factories/service-payment.factory.ts`

### 4. Use HTTPS

All payment operations require HTTPS. Firebase Hosting enforces this automatically.

### 5. PCI Compliance

By using Braintree's hosted fields:
- Card data never touches your servers
- PCI compliance simplified
- Braintree handles tokenization

## Performance Optimization

### 1. Conditional Rendering

Only render payment collector when needed.

**Pattern**: `apps/enrollment-portal/src/app/payment.component.html`

## Common Patterns

### Service Payment Flow

**Complete flow**: `apps/enrollment-portal/src/app/payment.component.ts` (`pay`)

**Key elements**:
- Extract payment method data (line 496)
- Guard check (line 497)
- Set processing state (lines 499-500)
- Call function with payment data (lines 508-523)
- Filter loading state (line 524)
- Update result based on success (lines 525-541)

### Donation Flow

Uses same patterns via `DonationHandler` and `DonationFactory`.

**Reference**: `apps/enrollment-portal/src/app/donate-full.component.ts`

### Enrollment Payment Flow

Similar pattern but stores payment method for later capture.

**Reference**: See enrollment workflow components for payment storage pattern

## Checkout for Several Children

The new enrollment (`/enroll`, #399) pays for several children at once: one Braintree sale and one `enrollment` record per child, sharing a `checkoutId` and `transactionId`. Rosters, refunds and finance keep working per child.

**The card form.** `card-form.spec.ts` checks every page's form with Braintree's real boxes and a made-up account (`support/braintree-stub.ts`), so it needs no keys and runs in CI. `new-enrollment-card.spec.ts` pays through Braintree's real form and sandbox: declined, a changed price, a lost answer, and refunding one child. It needs the same `.secret.local` and `BRAINTREE_SANDBOX_IN_EMULATOR=true` as the [sandbox tier](#integration-test-tiers), and is skipped in CI. Run it after changing the pay step or `PaymentCollectorComponent`. Pay waits for the form (`waitForCard()` in `pay.component.ts`), because Braintree needs a moment after the last digit.

**Order of work** (`libs/firebase/enrollment-functions/checkout/`):

1. `CheckoutRepository.begin` checks everything in one transaction and writes `families/{uid}/checkouts/{checkoutId}`. A family can have one unanswered payment at a time (`paying` in their progress).
2. `Till.charge` charges, with the checkout id as Braintree's order id.
3. `CheckoutRepository.complete` writes students, rosters and enrollments in one transaction. If that fails, for example because a class filled up, the charge is cancelled.

**Rules to keep:**

- **The page makes the checkout id** and sends the same one again after any answer that leaves doubt (`mayHavePaid`), so nobody is charged twice. The server answers a finished checkout from its record.
- **When we can't tell if a payment went through**, the family's place stays taken. The next try looks the payment up by order id first.
- **`PAID BUT NOT ENROLLED` in the logs** means a charge could neither be saved nor cancelled. A person has to fix it in Braintree. Staff are emailed about it: see [Unfinished Checkouts](#unfinished-checkouts).
- **Never call `braintree.refund(id)` without an amount for a shared payment**: it refunds every child. `isPaymentShared` says which are. Braintree can't refund part of a payment until it settles.
- **`finalCost` goes down with partial refunds**; `paidAmount` and `refundedAmount` keep what was paid and given back. `splitRefunds` divides Braintree's refund totals between children.
- **Each child is priced on their own** and the shares add up to the total (`_priceCheckout`), because refunds depend on it. Bundles count one child's classes
- **A multi-class discount counts the whole family's classes** in one checkout: each child's place counts, so two children in one class are two. A child with nothing eligible doesn't share in it. Classes added later, and the current enrollment, count on their own
- **Refunds after a shared discount**: `sharedDiscountIds` on an enrollment names the discounts a sibling helped to reach. Cancelling one child refunds what was paid for them, and the others keep theirs. A partial refund leaves the discount on the classes that child keeps; `minimumMetFor` in `previewPartialRevoke` is the one line that decides that. Staff can change the suggested amount

**Tests**: failures around the charge in `till.spec.ts`, everything else in `apps/functions-integration-tests/src/tests/checkout.spec.ts`, and the real Braintree sandbox in `src/sandbox/`. In the emulator, nonces starting with `fake-processor-declined` or `fake-gateway-rejected-fraud` are refused.

## Unfinished Checkouts

`checkUnfinishedCheckouts` (`libs/firebase/enrollment-functions/check-unfinished-checkouts/`) runs every morning at 8 Eastern and emails info@mountainsol.org about checkouts that stopped partway. It repairs nothing.

- **New enrollment**: a family still `paying` after 15 minutes. Its payment is found by order id.
- **Current enrollment** (`enroll`, `enrollAddendum`): a `pending` record from the last 7 days with no result after 15 minutes, or an enrolled one whose `areClassesSaved` is still `false`, so the child may be missing from a class roster.
- **No order id in the current enrollment, on purpose**: Braintree rejects a repeat sale only when the order id matches too, so an id per try would let a double click charge twice. The payment is matched by email, amount and time instead, and must not belong to another enrollment.
- **One email per problem**: the `mail` document's id is made from the problem and the checkout, so a repeat isn't sent.
- **If Braintree can't be reached**, nothing is sent for that checkout and the run fails. Google Cloud retries it up to three times, and the next morning's run looks again.
