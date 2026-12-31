import { Routes } from '@angular/router';
import { olderEnrollmentGuard } from '@sol/auth/user';
import { HeaderComponent } from '@sol/header';
import { adminGuard } from './admin.guard';
import { financeGuard } from './finance.guard';
import { medicAdminGuard } from './medic-admin.guard';
import { userGuard } from './user.guard';
import { provideClassList } from '@sol/angular/classes/list';
import { provideRequests } from '@sol/angular/request';

export const appRoutes: Routes = [
    {
        // The new enrollment (#399). Only for admins until it's switched on;
        // then links to the older one lead here too (see both guards).
        path: 'enroll',
        loadChildren: () =>
            import('@sol/classes/enroll').then((m) => m.enrollRoutes),
    },
    {
        // The video maker for the Slingshot Challenge. Open to anyone, and
        // everything a student makes stays on their phone.
        path: 'slingshot',
        loadChildren: () =>
            import('@sol/angular/slingshot').then((m) => m.slingshotRoutes),
    },
    {
        path: '',
        component: HeaderComponent,
        providers: [provideRequests()],
        children: [
            {
                path: 'user',
                loadChildren: () =>
                    import('@sol/auth/login').then((m) => m.authRoutes),
            },
            { path: '', redirectTo: 'classes', pathMatch: 'full' },
            {
                path: '',
                children: [
                    {
                        path: '',
                        canActivate: [userGuard],
                        children: [
                            {
                                path: 'account',
                                loadChildren: () =>
                                    import('@sol/account').then(
                                        (m) => m.accountRoutes
                                    ),
                            },
                            {
                                // Before `admin`: finance staff needn't be admins.
                                path: 'admin/finance',
                                canActivate: [financeGuard],
                                loadComponent: () =>
                                    import('@sol/angular/admin/finance').then(
                                        (m) => m.FinanceComponent
                                    ),
                            },
                            {
                                path: 'admin',
                                canActivate: [adminGuard],
                                children: [
                                    {
                                        path: '',
                                        pathMatch: 'full',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/dashboard').then(
                                                (m) => m.DashboardComponent
                                            ),
                                    },
                                    {
                                        path: 'invite/:semesterId',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/dashboard').then(
                                                (m) => m.InviteFamiliesComponent
                                            ),
                                    },
                                    {
                                        path: 'report',
                                        providers: [provideClassList()],
                                        loadComponent: () =>
                                            import('@sol/admin/class-printouts').then(
                                                (m) => m.ClassPrintoutsComponent
                                            ),
                                    },
                                    {
                                        path: 'contacts',
                                        providers: [provideClassList()],
                                        loadComponent: () =>
                                            import('@sol/angular/admin/contacts').then(
                                                (m) =>
                                                    m.ContactAudiencesComponent
                                            ),
                                    },
                                    {
                                        path: 'students',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/students').then(
                                                (m) =>
                                                    m.StudentInfoTableComponent
                                            ),
                                    },
                                    {
                                        path: 't-shirts',
                                        loadChildren: () =>
                                            import('./tshirts-component/tshirt-routes').then(
                                                (m) => m.tshirtRoutes
                                            ),
                                    },
                                    {
                                        path: 'enrollments',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/enrollments').then(
                                                (m) => m.EnrollmentsComponent
                                            ),
                                    },
                                    {
                                        path: 'classes',
                                        children: [
                                            {
                                                path: 'management',
                                                loadChildren: () =>
                                                    import('@sol/classes/class-management').then(
                                                        (m) =>
                                                            m.classManagementRoutes
                                                    ),
                                            },
                                        ],
                                    },
                                    {
                                        path: 'checks',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/checks').then(
                                                (m) => m.ChecksComponent
                                            ),
                                    },
                                    {
                                        path: 'discounts',
                                        loadChildren: () =>
                                            import('@sol/angular/admin/discounts').then(
                                                (m) => m.discountRoutes
                                            ),
                                    },
                                    {
                                        path: 'payment-categories',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/payment-categories').then(
                                                (m) =>
                                                    m.PaymentCategoriesComponent
                                            ),
                                    },
                                    {
                                        path: 'permissions',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/permissions').then(
                                                (m) =>
                                                    m.PermissionsEditorComponent
                                            ),
                                    },
                                    {
                                        path: 'units',
                                        loadChildren: () =>
                                            import('@sol/angular/admin/units').then(
                                                (m) => m.updateUnitsRoutes
                                            ),
                                    },
                                    {
                                        path: 'two-year-map',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/planner').then(
                                                (m) => m.TwoYearMapComponent
                                            ),
                                    },
                                    {
                                        path: 'ask-teachers',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/planner').then(
                                                (m) => m.AskTeachersComponent
                                            ),
                                    },
                                    {
                                        path: 'semester-draft',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/planner').then(
                                                (m) => m.SemesterDraftComponent
                                            ),
                                    },
                                    {
                                        path: 'messages',
                                        loadComponent: () =>
                                            import('@sol/angular/admin/enrollment-messages').then(
                                                (m) =>
                                                    m.EnrollmentMessagesEditorComponent
                                            ),
                                    },
                                ],
                            },
                        ],
                    },
                    {
                        // Families open this from a private link, signed out.
                        path: 'students/:linkId/units',
                        loadComponent: () =>
                            import('@sol/angular/units').then(
                                (m) => m.StudentUnitsPageComponent
                            ),
                    },
                    {
                        path: 'calendar',
                        loadChildren: () =>
                            import('@sol/classes/calendar').then(
                                (m) => m.calendarRoutes
                            ),
                    },
                    {
                        path: 'classes',
                        children: [
                            {
                                path: '',
                                redirectTo: 'enrollment',
                                pathMatch: 'full',
                            },
                            {
                                path: 'enrollment',
                                canActivate: [olderEnrollmentGuard],
                                loadChildren: () =>
                                    import('@sol/classes/enrollment').then(
                                        (m) => m.enrollmentRoutes
                                    ),
                            },
                        ],
                    },
                    {
                        path: 'make-donation',
                        loadComponent: () =>
                            import('./donate-full.component').then(
                                (m) => m.DonateFullComponent
                            ),
                    },
                    {
                        path: 'make-payment',
                        loadComponent: () =>
                            import('./payment.component').then(
                                (m) => m.PaymentComponent
                            ),
                    },
                    {
                        path: 'donate-venmo',
                        loadComponent: () =>
                            import('./donate.component').then(
                                (m) => m.DonateComponent
                            ),
                    },
                    {
                        path: 'medic/sign-up',
                        loadComponent: () =>
                            import('@sol/angular/medic/sign-up').then(
                                (m) => m.MedicSignUpComponent
                            ),
                    },
                ],
            },
            {
                path: 'medic/admin',
                canActivate: [userGuard, medicAdminGuard],
                loadChildren: () =>
                    import('@sol/angular/medic/admin').then(
                        (m) => m.medicAdminRoutes
                    ),
            },
            {
                path: '**',
                redirectTo: 'classes/enrollment',
                pathMatch: 'full',
            },
        ],
    },
];
