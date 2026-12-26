import { Routes } from '@angular/router';
import { provideRequests } from '@sol/angular/request';
import { FamilyStore } from './details/family.store';
import { UnitReadiness } from './classes/unit-readiness';
import { newEnrollmentGuard } from './new-enrollment.guard';
import { EnrollSteps } from './enroll-steps';
import { EnrollStore } from './enroll.store';
import { signedIn, signedInToAdd, signedOut } from './sign-in/sign-in.guards';
import { EnrollShellComponent } from './shell/enroll-shell.component';

/** Every step has its own address, so the browser's back button works. */
export const enrollRoutes: Routes = [
    {
        path: '',
        component: EnrollShellComponent,
        canActivateChild: [newEnrollmentGuard],
        providers: [
            provideRequests(),
            EnrollStore,
            FamilyStore,
            EnrollSteps,
            UnitReadiness,
        ],
        children: [
            { path: '', redirectTo: 'classes', pathMatch: 'full' },
            {
                path: 'classes',
                title: 'Pick classes | Mountain SOL',
                data: { step: 'classes' },
                loadComponent: () =>
                    import('./classes/class-picker.component').then(
                        (m) => m.ClassPickerComponent
                    ),
            },
            {
                path: 'sign-in',
                title: 'Save your place | Mountain SOL',
                data: { step: 'who', isAlwaysOpen: true },
                canActivate: [signedOut],
                loadComponent: () =>
                    import('./sign-in/sign-in.component').then(
                        (m) => m.SignInComponent
                    ),
            },
            {
                // Where emailed links land.
                path: 'sign-in/finish',
                title: 'Signing in | Mountain SOL',
                data: { step: 'who', isAlwaysOpen: true },
                loadComponent: () =>
                    import('./sign-in/finish-sign-in.component').then(
                        (m) => m.FinishSignInComponent
                    ),
            },
            ...['add', 'add/:child'].map((path) => ({
                // Where the button in confirmation emails goes.
                path,
                title: 'Add a class | Mountain SOL',
                data: { step: 'classes' },
                canActivate: [signedInToAdd],
                loadComponent: () =>
                    import('./add/add-class.component').then(
                        (m) => m.AddClassComponent
                    ),
            })),
            {
                path: 'who',
                title: "Who's going | Mountain SOL",
                data: { step: 'who' },
                canActivate: [signedIn],
                loadComponent: () =>
                    import('./who/who.component').then((m) => m.WhoComponent),
            },
            {
                path: 'who/add',
                title: 'Add a child | Mountain SOL',
                data: { step: 'who' },
                canActivate: [signedIn],
                loadComponent: () =>
                    import('./who/add-child.component').then(
                        (m) => m.AddChildComponent
                    ),
            },
            {
                path: 'details',
                title: 'Your details | Mountain SOL',
                data: { step: 'details' },
                canActivate: [signedIn],
                loadComponent: () =>
                    import('./details/details-list.component').then(
                        (m) => m.DetailsListComponent
                    ),
            },
            {
                path: 'details/child/:child/:screen',
                title: 'Your details | Mountain SOL',
                data: { step: 'details' },
                canActivate: [signedIn],
                loadComponent: () =>
                    import('./details/child-screen.component').then(
                        (m) => m.ChildScreenComponent
                    ),
            },
            {
                path: 'details/:screen',
                title: 'Your details | Mountain SOL',
                data: { step: 'details' },
                canActivate: [signedIn],
                loadComponent: () =>
                    import('./details/family-screen.component').then(
                        (m) => m.FamilyScreenComponent
                    ),
            },
            {
                path: 'permissions',
                title: 'Permissions | Mountain SOL',
                data: { step: 'permissions' },
                canActivate: [signedIn],
                loadComponent: () =>
                    import('./permissions/permissions.component').then(
                        (m) => m.PermissionsComponent
                    ),
            },
            {
                path: 'pay',
                title: 'Review and pay | Mountain SOL',
                data: { step: 'pay' },
                canActivate: [signedIn],
                loadComponent: () =>
                    import('./pay/pay.component').then((m) => m.PayComponent),
            },
            {
                path: 'done',
                title: 'All done | Mountain SOL',
                data: { step: 'pay' },
                canActivate: [signedIn],
                loadComponent: () =>
                    import('./pay/done.component').then((m) => m.DoneComponent),
            },
        ],
    },
];
