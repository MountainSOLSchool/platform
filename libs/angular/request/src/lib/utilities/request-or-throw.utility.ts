import { filter, Observable, of, switchMap, throwError } from 'rxjs';
import { Requested } from '../models/requested.type';
import { RequestedUtility } from './requested.utility';

/** Like `callFn`, but a failure reaches the caller instead of hanging. */
export function requestOrThrow<T>(
    functions: {
        call<T>(name: string, request?: unknown): Observable<Requested<T>>;
    },
    name: string,
    body?: unknown
): Observable<T> {
    return functions.call<T>(name, body).pipe(
        filter(RequestedUtility.isComplete),
        switchMap((response) =>
            RequestedUtility.isLoaded(response)
                ? of(response)
                : throwError(() => new Error(`${name} failed`))
        )
    );
}
