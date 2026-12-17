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

/**
 * Fails with an explanation when a sale was rejected because the sandbox
 * Control Panel does not define a custom field we send. Sandbox and
 * production are configured separately, so a field that works in prod can
 * still be missing here.
 */
export function expectSaleAccepted(
    response: FunctionResponse<unknown>,
    label: string
): void {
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
            "If the body hides Braintree's reason, the failed record's `errors` field in Firestore has it; " +
            'an undefined custom field (`purpose`/`note`) in the sandbox Control Panel is the usual cause.'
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
} as const;

/**
 * Sandbox amounts 2000.00–2999.99 are declined by the processor. (The
 * fake-processor-declined-* nonces only fail card verification; a sale
 * with them succeeds.)
 */
export const DECLINE_AMOUNT = 2000;

export const RUN_TAG = `sandbox-it-${Date.now().toString(36)}`;
