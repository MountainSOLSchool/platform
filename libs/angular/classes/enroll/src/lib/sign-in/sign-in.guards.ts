import { inject } from '@angular/core';
import {
    ActivatedRouteSnapshot,
    CanActivateFn,
    RedirectCommand,
    Router,
} from '@angular/router';
import { UserService } from '@sol/auth/user';
import { map, take } from 'rxjs';
import { ADD, afterSignIn } from './after-sign-in';

const redirectUnless =
    (
        wanted: 'signed in' | 'signed out',
        path: (route: ActivatedRouteSnapshot) => {
            commands: Array<string>;
            queryParams?: Record<string, string>;
        }
    ): CanActivateFn =>
    (route) => {
        const router = inject(Router);
        return inject(UserService)
            .isLoggedIn()
            .pipe(
                take(1),
                map((isLoggedIn) => {
                    if (isLoggedIn === (wanted === 'signed in')) return true;
                    const { commands, queryParams } = path(route);
                    return new RedirectCommand(
                        router.createUrlTree(commands, { queryParams })
                    );
                })
            );
    };

export const signedIn = redirectUnless('signed in', () => ({
    commands: ['/enroll/sign-in'],
}));
/** Comes back to adding a class once they've signed in. */
export const signedInToAdd = redirectUnless('signed in', ({ paramMap }) => ({
    commands: ['/enroll/sign-in'],
    queryParams: { [ADD]: paramMap.get('child') ?? '' },
}));
export const signedOut = redirectUnless('signed out', ({ queryParamMap }) => ({
    commands: afterSignIn(queryParamMap),
}));
