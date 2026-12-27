import { firstValueFrom, Subject } from 'rxjs';
import { shareForAWhile } from './share-for-a-while';

describe('shareForAWhile', () => {
    let requests: Array<Subject<string>>;
    const load = () => {
        requests.push(new Subject<string>());
        return requests[requests.length - 1];
    };
    const succeed = (request: Subject<string>, answer: string) => {
        request.next(answer);
        request.complete();
    };

    beforeEach(() => {
        requests = [];
        jest.useFakeTimers();
    });
    afterEach(() => jest.useRealTimers());

    it('asks once for everything that wants it, until the answer is old', async () => {
        const shared = shareForAWhile(load);
        const both = Promise.all([
            firstValueFrom(shared),
            firstValueFrom(shared),
        ]);
        succeed(requests[0], 'first');
        expect(await both).toEqual(['first', 'first']);
        expect(requests).toHaveLength(1);

        jest.advanceTimersByTime(6 * 60_000);
        const later = firstValueFrom(shared);
        succeed(requests[1], 'second');
        expect(await later).toBe('second');
    });

    it('keeps a newer answer when an older request fails late', async () => {
        const shared = shareForAWhile(load);
        const slow = firstValueFrom(shared);
        jest.advanceTimersByTime(6 * 60_000);
        const newer = firstValueFrom(shared);
        succeed(requests[1], 'newer');
        await newer;

        requests[0].error(new Error('timed out'));
        await expect(slow).rejects.toThrow('timed out');
        expect(await firstValueFrom(shared)).toBe('newer');
        expect(requests).toHaveLength(2);
    });
});
