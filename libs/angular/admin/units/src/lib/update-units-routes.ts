import type { Routes } from '@angular/router';
import { PastClassesComponent } from './past-classes.component';
import { UpdateUnitsComponent } from './update-units.component';

export const updateUnitsRoutes: Routes = [
    { path: 'past', component: PastClassesComponent },
    {
        path: '',
        component: UpdateUnitsComponent,
        canDeactivate: [
            (page: UpdateUnitsComponent) =>
                !page.hasChanges() ||
                confirm("Leave without saving? You'll lose your changes."),
        ],
    },
];
