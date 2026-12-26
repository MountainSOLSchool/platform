import {
    catchError,
    defer,
    type Observable,
    shareReplay,
    throwError,
} from 'rxjs';

const KEEP_MS = 5 * 60_000;

/** One request for everything on a page that needs it. A failure isn't kept. */
export function shareForAWhile<T>(load: () => Observable<T>): Observable<T> {
    interface Kept {
        at: number;
        answer: Observable<T>;
    }
    let latest: Kept | undefined;

    const ask = (): Kept => {
        const kept: Kept = {
            at: Date.now(),
            answer: load().pipe(
                catchError((error: unknown) => {
                    // A slow failure mustn't throw away a newer answer.
                    if (latest === kept) latest = undefined;
                    return throwError(() => error);
                }),
                shareReplay(1)
            ),
        };
        return kept;
    };

    return defer(() => {
        if (!latest || Date.now() - latest.at > KEEP_MS) latest = ask();
        return latest.answer;
    });
}
