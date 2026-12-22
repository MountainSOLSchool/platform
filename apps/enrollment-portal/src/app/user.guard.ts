import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { comingBackTo, UserService } from '@sol/auth/user';
import { map } from 'rxjs';

/** Sends anyone signed out to sign in, and then back here. */
export const userGuard: CanActivateFn = (_route, { url }) => {
    const router = inject(Router);
    return inject(UserService)
        .isLoggedIn()
        .pipe(
            map(
                (isLoggedIn) =>
                    isLoggedIn ||
                    router.createUrlTree(['/user/login'], {
                        queryParams: comingBackTo(url),
                    })
            )
        );
};
