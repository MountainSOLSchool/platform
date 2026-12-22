import { RequestedUtility } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { filter, Observable, of, switchMap, throwError } from 'rxjs';

/** Like `callFn`, but a failure reaches the caller instead of hanging. */
export function requestOrThrow<T>(
    functions: FirebaseFunctionsService,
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
