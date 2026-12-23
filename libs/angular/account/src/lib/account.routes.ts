import { Routes } from '@angular/router';
import { AccountShellComponent } from './account-shell.component';

export const accountRoutes: Routes = [
    {
        path: '',
        component: AccountShellComponent,
        children: [
            { path: '', redirectTo: 'enrollments', pathMatch: 'full' },
            {
                path: 'enrollments',
                title: 'Enrollments | Mountain SOL',
                loadComponent: () =>
                    import('./components/enrollments/account-enrollments.component').then(
                        (m) => m.AccountEnrollmentsComponent
                    ),
            },
            {
                path: 'students',
                title: 'Students | Mountain SOL',
                loadComponent: () =>
                    import('./components/students/account-students.component').then(
                        (m) => m.AccountStudentsComponent
                    ),
            },
            {
                path: 'manage',
                title: 'Manage Account | Mountain SOL',
                loadComponent: () =>
                    import('./components/reset-password/manage-account.component').then(
                        (m) => m.ManageAccountComponent
                    ),
            },
        ],
    },
];
