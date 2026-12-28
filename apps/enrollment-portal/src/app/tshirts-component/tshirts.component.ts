import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { map } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import {
    DataGridComponent,
    GridColumn,
    matchesSearch,
    TotalChipsComponent,
} from '@sol/angular/data-grid';
import { RequestedOperatorsUtility } from '@sol/angular/request';
import { rxResource } from '@angular/core/rxjs-interop';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { FormsModule } from '@angular/forms';
import { countSizes, sizeOf } from './size-counts';

interface StudentRow {
    firstName: string;
    lastName: string;
    size: string;
}

const COLUMNS: Array<GridColumn<StudentRow>> = [
    { key: 'lastName', header: 'Last Name', value: (s) => s.lastName ?? '' },
    { key: 'firstName', header: 'First Name', value: (s) => s.firstName ?? '' },
    { key: 'size', header: 'Shirt Size', value: (s) => s.size ?? '' },
];

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatFormFieldModule,
        MatProgressBarModule,
        MatSelectModule,
        MatInputModule,
        FormsModule,
        DataGridComponent,
        TotalChipsComponent,
    ],
    templateUrl: './tshirts.component.html',
    styles: `
        .filters {
            display: flex;
            flex-wrap: wrap;
            gap: 0.75rem;
            margin-bottom: 0.75rem;
        }
    `,
})
export class TshirtsComponent {
    readonly #functionsApi = inject(FirebaseFunctionsService);
    readonly #classesSemesterListService = inject(ClassesSemesterListService);

    readonly semesterOptions = rxResource({
        stream: () =>
            this.#classesSemesterListService
                .getAllSemestersWithCurrentFirst()
                .pipe(RequestedOperatorsUtility.ignoreAllStatesButLoaded()),
    });

    readonly selectedSemester = linkedSignal(
        () => this.semesterOptions.value()?.[0]?.id ?? ''
    );

    readonly students = rxResource({
        params: () => this.selectedSemester(),
        stream: ({ params: selectedSemester }) =>
            this.#functionsApi
                .call<{
                    list: Array<StudentRow>;
                }>('tshirts', { semesterId: selectedSemester })
                .pipe(
                    RequestedOperatorsUtility.ignoreAllStatesButLoaded(),
                    map(({ list }) =>
                        list.sort((a, b) => {
                            const lastNameDiff = a.lastName.localeCompare(
                                b.lastName
                            );
                            return lastNameDiff === 0
                                ? a.firstName.localeCompare(b.firstName)
                                : lastNameDiff;
                        })
                    )
                ),
    });

    readonly sizes = linkedSignal<string, Array<string>>({
        source: this.selectedSemester,
        computation: () => [],
    });
    readonly search = signal('');

    readonly #list = computed(() =>
        this.students.hasValue() ? this.students.value() : []
    );
    readonly sizeCounts = computed(() =>
        countSizes(this.#list()).map(({ size, count }) => ({
            id: size,
            name: size,
            count,
        }))
    );
    readonly rows = computed(() => {
        const sizes = this.sizes();
        return this.#list().filter(
            (student) =>
                (!sizes.length || sizes.includes(sizeOf(student))) &&
                matchesSearch(student, COLUMNS, this.search())
        );
    });
    readonly columns = COLUMNS;
}
