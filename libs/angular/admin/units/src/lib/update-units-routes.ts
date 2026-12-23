import type { Routes } from '@angular/router';
import { UpdateUnitsComponent } from './update-units.component';

export const updateUnitsRoutes: Routes = [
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
