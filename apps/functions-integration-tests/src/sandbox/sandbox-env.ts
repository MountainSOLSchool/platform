import { SystemPaymentCategory } from '@sol/payments/domain';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { BraintreeGateway, Environment, Transaction } from 'braintree';
import type { FunctionResponse } from '../utils';

// The functions emulator reads Braintree secrets from the repo-root
// .secret.local, so the tests read the same file to look transactions up.
const SECRET_FILE = resolve(__dirname, '../../../../.secret.local');

const CREDENTIAL_NAMES = [
    'BRAINTREE_MERCHANT_ID',
    'BRAINTREE_PUBLIC_KEY',
    'BRAINTREE_PRIVATE_KEY',
] as const;

function readSecretFile(): Record<string, string> {
    if (!existsSync(SECRET_FILE)) {
        return {};
    }
    return Object.fromEntries(
        readFileSync(SECRET_FILE, 'utf8')
            .split('\n')
            .map((line) => line.trim())
            .filter(
                (line) => line && !line.startsWith('#') && line.includes('=')
            )
            .map((line) => {
                const i = line.indexOf('=');
                return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
            })
    );
}

function loadCredentials() {
    const fromFile = readSecretFile();
    const values = CREDENTIAL_NAMES.map(
        (name) => process.env[name] || fromFile[name] || ''
    );
    // CI's hermetic job writes placeholder `fake_*` values; those are not creds.
    if (values.some((v) => !v || v.startsWith('fake_'))) {
        return undefined;
    }
    const [merchantId, publicKey, privateKey] = values;
    return { merchantId, publicKey, privateKey };
}

const flagEnabled = process.env['BRAINTREE_SANDBOX_IN_EMULATOR'] === 'true';
const credentials = loadCredentials();

if (flagEnabled && !credentials) {
    throw new Error(
        'BRAINTREE_SANDBOX_IN_EMULATOR=true but no Braintree sandbox credentials were found. ' +
            `Put BRAINTREE_MERCHANT_ID / BRAINTREE_PUBLIC_KEY / BRAINTREE_PRIVATE_KEY (sandbox values) in ${SECRET_FILE}.`
    );
}

export const SANDBOX_ENABLED = flagEnabled && credentials !== undefined;

/** `describe` when the sandbox tier is enabled, otherwise a skipped suite. */
export const describeSandbox: jest.Describe = SANDBOX_ENABLED
    ? describe
    : describe.skip;

if (!SANDBOX_ENABLED) {
    console.warn(
        'Braintree sandbox tier skipped: set BRAINTREE_SANDBOX_IN_EMULATOR=true and put sandbox credentials in .secret.local. ' +
            'See ai/payment-processing.md#integration-test-tiers.'
    );
}

let gateway: BraintreeGateway | undefined;

export function sandboxGateway(): BraintreeGateway {
    if (!credentials) {
        throw new Error('Braintree sandbox credentials are not configured');
    }
    gateway ??= new BraintreeGateway({
        environment: Environment.Sandbox,
        ...credentials,
    });
    return gateway;
}

export function findTransaction(id: string): Promise<Transaction> {
    return sandboxGateway().transaction.find(id);
}

/** Braintree's search can take a few seconds to list a new sale. */
export async function waitUntilFound(orderId: string): Promise<void> {
    for (let attempt = 0; attempt < 15; attempt++) {
        const found = await new Promise<boolean>((resolve, reject) => {
            let isFound = false;
            const stream = sandboxGateway().transaction.search((search) => {
                search.orderId().is(orderId);
            });
            stream.on('data', () => (isFound = true));
            stream.on('end', () => resolve(isFound));
            stream.on('error', reject);
        });
        if (found) return;
        await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error(`Braintree never listed the sale for ${orderId}`);
}

const REFUSED_STATUSES = ['gateway_rejected', 'processor_declined', 'failed'];

/**
 * Looks up why Braintree refused a sale. A gateway rejection (such as a
 * duplicate) has no validation errors, so our endpoints return an empty
 * `errors` list. The failed record's `refusal` has the reason too, but where
 * that record is differs by endpoint, so this asks Braintree.
 */
async function findRefusalReason(amount: number): Promise<string> {
    // Braintree's search index can lag a new sale by a few seconds.
    for (let attempt = 0; attempt < 6; attempt++) {
        const refused = (await searchByAmount(amount)).filter((t) =>
            REFUSED_STATUSES.includes(t.status)
        );
        if (refused.length > 0) {
            return refused
                .map((t) =>
                    [
                        t.status,
                        t.gatewayRejectionReason,
                        t.processorResponseCode,
                        t.processorResponseText,
                    ]
                        .filter(Boolean)
                        .join(' / ')
                )
                .join('; ');
        }
        await new Promise((r) => setTimeout(r, 2000));
    }
    return 'no refused transaction found, so the request probably failed validation';
}

function searchByAmount(amount: number): Promise<Transaction[]> {
    return new Promise((resolve, reject) => {
        const found: Transaction[] = [];
        const stream = sandboxGateway().transaction.search((search) => {
            search.amount().is(amount.toFixed(2));
            search.createdAt().min(new Date(RUN_STARTED));
        });
        stream.on('data', (t: Transaction) => found.push(t));
        stream.on('end', () => resolve(found));
        stream.on('error', reject);
    });
}

/**
 * Fails with an explanation when a sale was rejected because the sandbox
 * Control Panel does not define a custom field we send. Sandbox and
 * production are configured separately, so a field that works in prod can
 * still be missing here.
 */
export async function expectSaleAccepted(
    response: FunctionResponse<unknown>,
    label: string,
    amount: number
): Promise<void> {
    if (response.status === 200) {
        const body = response.raw as { data?: { success?: boolean } };
        if (body.data?.success !== false) {
            return;
        }
    }
    const raw = JSON.stringify(response.raw);
    if (/Venmo Profile ID does not exist/i.test(raw)) {
        throw new Error(
            `${label}: ${raw}. BRAINTREE_VENMO_PROFILE_ID must be a Venmo profile of the SANDBOX ` +
                'merchant (Control Panel > Settings > Processing > Venmo), not the production one.'
        );
    }
    if (/custom field/i.test(raw)) {
        throw new Error(
            `${label}: Braintree sandbox rejected a custom field (${raw}). ` +
                'Every key we send in customFields (currently `purpose` and `note`) must be defined in the ' +
                'SANDBOX Control Panel under Settings > Processing > Custom Fields, as "Store and Pass Back". ' +
                'Sandbox and production are configured separately.'
        );
    }
    throw new Error(
        `${label}: expected the sandbox sale to succeed, got HTTP ${response.status}: ${raw}. ` +
            `Braintree's reason: ${await findRefusalReason(amount)}`
    );
}

/** A default category the Make Payment form offers. */
export const PAYMENT_FORM_CATEGORY = 'outfitter';

/** `customFields.purpose` carries the payment's finance category id (#379). */
export const EXPECTED_PURPOSE = {
    payment: PAYMENT_FORM_CATEGORY,
    donate: SystemPaymentCategory.Donation,
    donateVenmo: SystemPaymentCategory.Donation,
    enrollMedic: SystemPaymentCategory.MedicalClass,
    enroll: SystemPaymentCategory.Tuition,
} as const;

/** Braintree server-side test nonces and amounts (no browser needed). */
export const NONCES = {
    card: 'fake-valid-nonce',
    consumed: 'fake-consumed-nonce',
    venmo: 'fake-venmo-account-nonce',
    applePay: 'fake-apple-pay-visa-nonce',
    googlePay: 'fake-android-pay-visa-nonce',
} as const;

/**
 * Sandbox amounts 2000.00–2999.99 are declined by the processor. (The
 * fake-processor-declined-* nonces only fail card verification; a sale
 * with them succeeds.)
 */
export const DECLINE_AMOUNT = 2000;

const RUN_STARTED = Date.now();

export const RUN_TAG = `sandbox-it-${RUN_STARTED.toString(36)}`;

/** Width of the range each base amount varies in; space bases this far apart. */
const SALE_AMOUNT_SPREAD = 30;

/**
 * An amount for a sale that should succeed: `base` plus up to $29.99, picked
 * from the same start time as RUN_TAG. Every PR shares one sandbox merchant,
 * and Braintree rejects a repeat of a recent sale (same amount, payment method
 * and order id) as a duplicate, so fixed amounts fail when runs overlap.
 */
export function saleAmount(base: number): number {
    const extraCents = RUN_STARTED % (SALE_AMOUNT_SPREAD * 100);
    return (base * 100 + extraCents) / 100;
}
