import { createHash } from 'node:crypto';
import type { Request } from 'firebase-functions/v2/https';
import { DatabaseUtility } from '@sol/firebase/database';

const WINDOW_MS = 60 * 60 * 1000;

/**
 * Attempts allowed per hour. Generous on purpose: a family retrying a declined
 * card, or a room of people donating over one Wi-Fi, must never reach them.
 */
export const PAYMENT_LIMITS = { address: 40, person: 12 } as const;

type Counted = keyof typeof PAYMENT_LIMITS;

/**
 * The visitor's address as Google's front end saw it. It adds its entry last;
 * entries before that came with the request and can say anything.
 */
export function visitorAddress(
    request: Pick<Request, 'headers'>
): string | undefined {
    return [request.headers['x-forwarded-for']]
        .flat()
        .join(',')
        .split(',')
        .pop()
        ?.trim();
}

/**
 * Counts a payment attempt and says whether it's within the limits. Counters
 * hold hashes, never emails or addresses. If counting fails the payment goes
 * on: a database problem must not stop families from paying.
 */
export async function withinPaymentLimits(
    endpoint: string,
    counted: Record<Counted, unknown>,
    now = Date.now()
): Promise<boolean> {
    const results = await Promise.all(
        (Object.keys(PAYMENT_LIMITS) as Array<Counted>).map(async (kind) => {
            const value = counted[kind];
            if (typeof value !== 'string' || !value.trim()) {
                return true;
            }
            try {
                const attempts = await countAttempt(
                    `${endpoint}:${kind}:${hash(value)}`,
                    now
                );
                return attempts <= PAYMENT_LIMITS[kind];
            } catch (error) {
                console.error('Could not count a payment attempt:', error);
                return true;
            }
        })
    );
    const allowed = results.every(Boolean);
    if (!allowed) {
        console.warn(JSON.stringify({ event: 'payment_limited', endpoint }));
    }
    return allowed;
}

async function countAttempt(key: string, now: number): Promise<number> {
    const windowStart = Math.floor(now / WINDOW_MS) * WINDOW_MS;
    const db = DatabaseUtility.getDatabase();
    const counter = db
        .collection('payment_attempts')
        .doc(`${key}:${windowStart}`);
    return await db.runTransaction(async (transaction) => {
        const attempts =
            ((await transaction.get(counter)).data()?.['attempts'] ?? 0) + 1;
        transaction.set(counter, {
            attempts,
            // Read by the collection's time-to-live policy, which clears these.
            expiresAt: new Date(windowStart + 2 * WINDOW_MS),
        });
        return attempts;
    });
}

const hash = (value: string) =>
    createHash('sha256')
        .update(value.trim().toLowerCase())
        .digest('hex')
        .slice(0, 32);
