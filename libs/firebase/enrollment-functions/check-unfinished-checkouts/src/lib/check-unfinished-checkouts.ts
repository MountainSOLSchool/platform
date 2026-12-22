import { defineSecret, defineString } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { Braintree } from '@sol/payments/braintree';
import { alertStaff } from './alert-staff';
import { findSaleId } from './find-sale-id';
import { findUnfinishedCheckouts } from './find-unfinished-checkouts';

const secrets = Object.fromEntries(
    Braintree.SECRET_NAMES.map((name) => [name, defineSecret(name)])
) as Record<
    (typeof Braintree.SECRET_NAMES)[number],
    ReturnType<typeof defineSecret>
>;
const BRAINTREE_ENV = defineString('BRAINTREE_ENV');

/** Emails staff about checkouts that stopped partway. It repairs nothing. */
export async function checkCheckouts(
    braintree: Parameters<typeof findSaleId>[0],
    now = new Date()
): Promise<void> {
    const results = await Promise.allSettled(
        (await findUnfinishedCheckouts(now)).map(async (checkout) => {
            const saleId =
                checkout.stoppedAt === 'payment'
                    ? await findSaleId(braintree, checkout)
                    : undefined;
            await alertStaff(checkout, saleId);
        })
    );
    // Shows as failed in Google Cloud, which then runs it again.
    const failures = results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason] : []
    );
    if (failures.length > 0) {
        throw new AggregateError(failures, 'Some checkouts were not checked');
    }
}

export const checkUnfinishedCheckouts = onSchedule(
    {
        schedule: 'every day 08:00',
        timeZone: 'America/New_York',
        // For when Braintree can't be reached: the next run is a day away.
        retryCount: 3,
        secrets: Object.values(secrets),
    },
    async () => {
        const values = Object.fromEntries(
            Object.entries(secrets).map(([name, secret]) => [
                name,
                secret.value(),
            ])
        ) as Record<(typeof Braintree.SECRET_NAMES)[number], string>;
        await checkCheckouts(
            new Braintree(values, { BRAINTREE_ENV: BRAINTREE_ENV.value() })
        );
    }
);
