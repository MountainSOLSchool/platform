import type { ClassEnrollmentDbo } from '@sol/classes/enrollment/repository';
import { DatabaseUtility } from '@sol/firebase/database';

export interface UnfinishedCheckout {
    id: string;
    /** The current enrollment sends Braintree no order id. See `findSaleId`. */
    recordedTransactionIds?: ReadonlySet<string>;
    stoppedAt: 'payment' | 'classes';
    startedAt: Date;
    total: number;
    email: string;
}

const MINUTE_MS = 60_000;
/** Longer than a function can run, and for Braintree to list a new sale. */
export const UNFINISHED_AFTER_MS = 15 * MINUTE_MS;
/** Older ones have been reported, or are from before this check. */
const CURRENT_FLOW_LOOKBACK_MS = 7 * 24 * 60 * MINUTE_MS;

export async function findUnfinishedCheckouts(
    now: Date
): Promise<Array<UnfinishedCheckout>> {
    const found = await Promise.all([
        inNewEnrollment(now),
        inCurrentEnrollment(now),
    ]);
    return found.flat();
}

/** A family is `paying` until its checkout is answered. */
async function inNewEnrollment(now: Date): Promise<Array<UnfinishedCheckout>> {
    const database = DatabaseUtility.getDatabase();
    const { docs } = await database
        .collectionGroup('progress')
        .where(
            'paying.startedAt',
            '<',
            new Date(now.getTime() - UNFINISHED_AFTER_MS).toISOString()
        )
        .get();
    const found = await Promise.all(
        docs.map(async (progress) => {
            const id: string = progress.get('paying.checkoutId');
            const checkout = await progress.ref.parent.parent
                ?.collection('checkouts')
                .doc(id)
                .get();
            // It can be answered between the two reads.
            if (!checkout?.exists || checkout.get('answer')) return [];
            return [
                {
                    id,
                    stoppedAt: 'payment' as const,
                    startedAt: new Date(checkout.get('startedAt')),
                    total: checkout.get('total'),
                    email: checkout.get('email'),
                },
            ];
        })
    );
    return found.flat();
}

/**
 * Before charging, `enroll` and `enrollAddendum` save a `pending` record. Its
 * result is another record, whose `relatedId` is the pending one's id.
 */
async function inCurrentEnrollment(
    now: Date
): Promise<Array<UnfinishedCheckout>> {
    const { docs } = await DatabaseUtility.getDatabase()
        .collection('enrollment')
        .where(
            'timestamp',
            '>=',
            new Date(now.getTime() - CURRENT_FLOW_LOOKBACK_MS)
        )
        .get();
    const records = docs.map((doc) => ({
        ...(doc.data() as ClassEnrollmentDbo),
        id: doc.id,
        startedAt: doc.get('timestamp').toDate() as Date,
    }));
    const withResult = new Set(records.map(({ relatedId }) => relatedId));
    const recordedTransactionIds = new Set(
        records.flatMap(({ transactionId }) => transactionId || [])
    );
    return records
        .filter(
            ({ startedAt }) =>
                now.getTime() - startedAt.getTime() > UNFINISHED_AFTER_MS
        )
        .flatMap((record) => {
            const stoppedAt =
                record.status === 'pending' && !withResult.has(record.id)
                    ? 'payment'
                    : record.status === 'enrolled' &&
                        record.areClassesSaved === false
                      ? 'classes'
                      : undefined;
            return stoppedAt
                ? [
                      {
                          id: record.id,
                          recordedTransactionIds,
                          stoppedAt,
                          startedAt: record.startedAt,
                          total: record.finalCost,
                          email: record.contactEmail,
                      },
                  ]
                : [];
        });
}
