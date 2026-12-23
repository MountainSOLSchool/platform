import {
    PAYMENT_LIMITS,
    visitorAddress,
    withinPaymentLimits,
} from './payment-limit.utility';

const mockRunTransaction = jest.fn();
const mockDoc = jest.fn((id: string) => id);
jest.mock('@sol/firebase/database', () => ({
    DatabaseUtility: {
        getDatabase: () => ({
            collection: () => ({ doc: mockDoc }),
            runTransaction: mockRunTransaction,
        }),
    },
}));

const HOUR = 60 * 60 * 1000;

describe('payment limits', () => {
    let counters: Map<string, { attempts: number }>;

    beforeEach(() => {
        counters = new Map();
        jest.spyOn(console, 'warn').mockImplementation();
        mockRunTransaction.mockImplementation((run) =>
            run({
                get: async (id: string) => ({ data: () => counters.get(id) }),
                set: (id: string, value: { attempts: number }) =>
                    counters.set(id, value),
            })
        );
    });

    const pay = async (times: number, person: string, now = 0) => {
        const results: Array<boolean> = [];
        for (let i = 0; i < times; i++) {
            results.push(
                await withinPaymentLimits(
                    'donate',
                    { address: undefined, person },
                    now
                )
            );
        }
        return results;
    };

    it('refuses a person only once they pass the limit', async () => {
        const results = await pay(PAYMENT_LIMITS.person + 1, 'a@test.com');
        expect(results.slice(0, -1).every(Boolean)).toBe(true);
        expect(results.at(-1)).toBe(false);
    });

    it('counts the same email however it is typed', async () => {
        await pay(PAYMENT_LIMITS.person, 'a@test.com');
        expect(await pay(1, ' A@Test.com ')).toEqual([false]);
        expect(await pay(1, 'b@test.com')).toEqual([true]);
    });

    it('starts again the next hour', async () => {
        await pay(PAYMENT_LIMITS.person + 1, 'a@test.com');
        expect(await pay(1, 'a@test.com', HOUR)).toEqual([true]);
    });

    it('stores no emails or addresses', async () => {
        await withinPaymentLimits('donate', {
            address: '203.0.113.9',
            person: 'a@test.com',
        });
        const ids = [...counters.keys()].join();
        expect(ids).not.toContain('test.com');
        expect(ids).not.toContain('203.0.113.9');
    });

    it('lets the payment through when counting fails', async () => {
        jest.spyOn(console, 'error').mockImplementation();
        mockRunTransaction.mockRejectedValue(new Error('unavailable'));
        expect(await pay(1, 'a@test.com')).toEqual([true]);
    });

    it('uses the address Google added, not ones the visitor sent', () => {
        expect(
            visitorAddress({
                headers: { 'x-forwarded-for': '1.1.1.1, 203.0.113.9' },
            })
        ).toBe('203.0.113.9');
        expect(visitorAddress({ headers: {} })).toBeFalsy();
    });
});
