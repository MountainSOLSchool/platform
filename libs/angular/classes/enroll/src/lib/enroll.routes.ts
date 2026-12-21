import { Routes } from '@angular/router';
import { provideRequests } from '@sol/angular/request';
import { EnrollStore } from './enroll.store';
import { EnrollShellComponent } from './shell/enroll-shell.component';

/** Every step has its own address, so the browser's back button works. */
export const enrollRoutes: Routes = [
    {
        path: '',
        component: EnrollShellComponent,
        providers: [provideRequests(), EnrollStore],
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
                path: 'who',
                title: "Who's going | Mountain SOL",
                data: { step: 'who' },
                loadComponent: () =>
                    import('./who/who.component').then((m) => m.WhoComponent),
            },
        ],
    },
];
