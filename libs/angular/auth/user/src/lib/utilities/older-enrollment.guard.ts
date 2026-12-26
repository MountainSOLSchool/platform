import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { NewEnrollmentAccess } from '../services/new-enrollment-access.service';

export const STAY_ON_OLDER_ENROLLMENT = 'stay on the older enrollment';

/**
 * Once the new enrollment is open, every link to the older one leads there.
 * `?classic` still opens the older one, for staff to hand out if a family gets
 * stuck. So do its addendum pages, the only place to add extras to a class.
 */
export const olderEnrollmentGuard: CanActivateFn = (route, state) => {
    const router = inject(Router);
    if (
        route.queryParamMap.has('classic') ||
        state.url.startsWith('/classes/enrollment/addendum/') ||
        router.currentNavigation()?.extras.info === STAY_ON_OLDER_ENROLLMENT
    ) {
        return true;
    }
    return inject(NewEnrollmentAccess)
        .isOpen()
        .pipe(
            map(
                (isOpen) =>
                    !isOpen ||
                    // With what the link asked for, such as a class to add.
                    router.createUrlTree(['/enroll/classes'], {
                        queryParams: route.queryParams,
                    })
            )
        );
};
