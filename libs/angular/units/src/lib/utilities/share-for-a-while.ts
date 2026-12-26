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
    let latest: { at: number; answer: Observable<T> } | undefined;
    return defer(() => {
        if (!latest || Date.now() - latest.at > KEEP_MS) {
            latest = {
                at: Date.now(),
                answer: load().pipe(
                    catchError((error: unknown) => {
                        latest = undefined;
                        return throwError(() => error);
                    }),
                    shareReplay(1)
                ),
            };
        }
        return latest.answer;
    });
}
