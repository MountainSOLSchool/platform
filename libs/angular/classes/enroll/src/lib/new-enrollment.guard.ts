import { inject } from '@angular/core';
import { CanActivateChildFn, RedirectCommand, Router } from '@angular/router';
import { NewEnrollmentAccess, STAY_ON_OLDER_ENROLLMENT } from '@sol/auth/user';
import { map } from 'rxjs';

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
                    new RedirectCommand(
                        router.createUrlTree(['/classes/enrollment'], {
                            queryParams: route.queryParams,
                        }),
                        // Or it would send them straight back if the switch
                        // answers differently the second time.
                        { info: STAY_ON_OLDER_ENROLLMENT }
                    )
            )
        );
};
