import { inject } from '@angular/core';
import {
    CanActivateFn,
    RedirectCommand,
    Router,
    Routes,
} from '@angular/router';
import { nextPage, UserService } from '@sol/auth/user';
import { map, take } from 'rxjs';
import { FinishLoginComponent } from './sign-in/finish-login.component';
import { LoginComponent } from './sign-in/login.component';

const goOnWhenSignedIn: CanActivateFn = ({ queryParamMap }) => {
    const router = inject(Router);
    return inject(UserService)
        .isLoggedIn()
        .pipe(
            take(1),
            map(
                (isLoggedIn) =>
                    !isLoggedIn ||
                    new RedirectCommand(
                        router.parseUrl(nextPage(queryParamMap))
                    )
            )
        );
};

export const authRoutes: Routes = [
    { path: 'login/finish', component: FinishLoginComponent },
    ...['login', 'create'].map((path) => ({
        path,
        component: LoginComponent,
        canActivate: [goOnWhenSignedIn],
    })),
];
