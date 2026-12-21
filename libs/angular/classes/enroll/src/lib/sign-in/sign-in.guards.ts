import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { UserService } from '@sol/auth/user';
import { map, take } from 'rxjs';

const redirectUnless =
    (wanted: 'signed in' | 'signed out', path: string): CanActivateFn =>
    () => {
        const router = inject(Router);
        return inject(UserService)
            .isLoggedIn()
            .pipe(
                take(1),
                map(
                    (isLoggedIn) =>
                        isLoggedIn === (wanted === 'signed in') ||
                        new RedirectCommand(router.parseUrl(path))
                )
            );
    };

export const signedIn = redirectUnless('signed in', '/enroll/sign-in');
export const signedOut = redirectUnless('signed out', '/enroll/who');
