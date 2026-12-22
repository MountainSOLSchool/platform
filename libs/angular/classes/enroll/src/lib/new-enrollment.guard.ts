import { inject, Injectable } from '@angular/core';
import { CanActivateChildFn, RedirectCommand, Router } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { UserService } from '@sol/auth/user';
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

/** Whether this person may use the new enrollment. The server checks too. */
@Injectable({ providedIn: 'root' })
export class NewEnrollmentAccess {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly user = inject(UserService).getUser();

    /** Asked once a visit, or again after a failure. */
    private readonly isOpen = requestOrThrow<GetNewEnrollmentStatusResponse>(
        this.functions,
        'getNewEnrollmentStatus'
    ).pipe(
        map(({ isOpen }) => isOpen),
        shareReplay(1)
    );

    isAllowed(): Observable<boolean> {
        return this.isOpen.pipe(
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

/**
 * Sends everyone but admins to the current enrollment while the new one is
 * switched off. Signing in stays open, so admins and people with an emailed
 * link can finish; whoever they are is checked on the next page.
 */
export const newEnrollmentGuard: CanActivateChildFn = (route) => {
    if (route.data['isAlwaysOpen']) return true;
    const router = inject(Router);
    return inject(NewEnrollmentAccess)
        .isAllowed()
        .pipe(
            map(
                (isAllowed) =>
                    isAllowed ||
                    new RedirectCommand(router.parseUrl('/classes/enrollment'))
            )
        );
};
