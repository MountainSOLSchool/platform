import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { GetNewEnrollmentStatusResponse } from '@sol/ts/firebase/api-types';
import {
    catchError,
    map,
    Observable,
    of,
    shareReplay,
    switchMap,
    take,
} from 'rxjs';
import { UserService } from './user.service';

/** Whether this person may use the new enrollment. The server checks too. */
@Injectable({ providedIn: 'root' })
export class NewEnrollmentAccess {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly user = inject(UserService).getUser();

    /** Asked once a visit, or again after a failure. */
    private readonly status = requestOrThrow<GetNewEnrollmentStatusResponse>(
        this.functions,
        'getNewEnrollmentStatus'
    ).pipe(
        map(({ isOpen }) => isOpen),
        shareReplay(1)
    );

    /** Open to everyone, so it's where enrolling happens now. */
    isOpen(): Observable<boolean> {
        return this.status.pipe(catchError(() => of(false)));
    }

    isAllowed(): Observable<boolean> {
        return this.status.pipe(
            switchMap((isOpen) => (isOpen ? of(true) : this.isAdmin())),
            // The current enrollment always works, so it's the safe answer.
            catchError(() => of(false))
        );
    }

    private isAdmin(): Observable<boolean> {
        return this.user.pipe(
            take(1),
            switchMap((user) =>
                user
                    ? requestOrThrow<Array<string>>(
                          this.functions,
                          'roles'
                      ).pipe(map((roles) => roles.includes('admin')))
                    : of(false)
            )
        );
    }
}
