import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { GetNewEnrollmentStatusResponse } from '@sol/ts/firebase/api-types';
import {
    catchError,
    defer,
    EMPTY,
    filter,
    map,
    Observable,
    of,
    shareReplay,
    switchMap,
    take,
    tap,
    timeout,
} from 'rxjs';
import { UserService } from './user.service';

/**
 * The answer usually takes under a second. After a quiet spell the server has
 * to start first, which has taken over five, and nobody should wait for that.
 */
const LONGEST_WAIT_MS = 2500;

/**
 * Whether this person may use the new enrollment. It's where enrolling happens
 * now, so that's the answer unless we're told otherwise. The server checks
 * every step too.
 */
@Injectable({ providedIn: 'root' })
export class NewEnrollmentAccess {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly user = inject(UserService).getUser();

    private answer?: boolean;
    /** Asked once a visit, or again after a failure. */
    private asking?: {
        answer: Observable<boolean>;
        /** Undefined when it didn't come in time, or at all. */
        inTime: Observable<boolean | undefined>;
    };

    /** Open to everyone. */
    isOpen(): Observable<boolean> {
        return this.status().pipe(map((isOpen) => isOpen ?? true));
    }

    isAllowed(): Observable<boolean> {
        return this.status().pipe(
            switchMap((isOpen) =>
                isOpen === false ? this.isAdmin() : of(true)
            )
        );
    }

    /**
     * For whoever was let in before the answer came: emits if it then turns out
     * they shouldn't have been.
     */
    turnsOutClosed(): Observable<unknown> {
        return defer(() =>
            this.answer === undefined && this.asking
                ? this.asking.answer.pipe(
                      filter((isOpen) => !isOpen),
                      switchMap(() => this.isAdmin()),
                      filter((isAdmin) => !isAdmin),
                      catchError(() => EMPTY)
                  )
                : EMPTY
        );
    }

    private status(): Observable<boolean | undefined> {
        return defer(() =>
            this.answer === undefined
                ? (this.asking ??= this.ask()).inTime
                : of(this.answer)
        );
    }

    private ask() {
        const answer = requestOrThrow<GetNewEnrollmentStatusResponse>(
            this.functions,
            'getNewEnrollmentStatus'
        ).pipe(
            map(({ isOpen }) => isOpen),
            tap({
                next: (isOpen) => (this.answer = isOpen),
                error: () => (this.asking = undefined),
            }),
            // Carries on when it's late, so the next page knows.
            shareReplay(1)
        );
        return {
            answer,
            inTime: answer.pipe(
                timeout({
                    first: LONGEST_WAIT_MS,
                    with: () => of(undefined),
                }),
                catchError(() => of(undefined)),
                // One wait for everyone, however many pages ask.
                shareReplay(1)
            ),
        };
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
            ),
            catchError(() => of(false))
        );
    }
}
