import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { ActivatedRoute } from '@angular/router';
import type { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    FullUnitsAndPathsResponse,
    GetStudentCompletedUnitsRequest,
    GetStudentCompletedUnitsResponse,
} from '@sol/ts/firebase/api-types';
import {
    catchError,
    forkJoin,
    map,
    type Observable,
    of,
    switchMap,
} from 'rxjs';
import { toOakPaths } from '../utilities/curriculum';
import { planOak } from '../utilities/oak-picture';
import { openClassesByUnit } from '../utilities/open-classes';
import { buildStudentOak } from '../utilities/student-oak';
import { StudentOakComponent } from './student-oak.component';

type ClassesBySemester = Record<
    string,
    { classes: Array<SemesterClass>; groups: Array<SemesterClassGroup> }
>;

/**
 * A student's progress through the paths, as an oak that grows. Families open it from a
 * private link without signing in, so it shows only a first name and units.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatButton, MatProgressSpinner, StudentOakComponent],
    styles: [
        `
            :host {
                display: block;
                margin: -1rem;
            }
            .problem {
                padding: 1rem;
            }
            .spinner {
                margin: 2rem auto;
            }
        `,
    ],
    template: `
        @if (progress.error()) {
            <div class="problem" role="alert">
                <p>
                    We couldn't open this learning path. Check the link and your
                    connection, then try again.
                </p>
                <button mat-button type="button" (click)="progress.reload()">
                    Try again
                </button>
            </div>
        } @else if (oak(); as oak) {
            <sol-student-oak [oak]="oak" />
        } @else {
            <mat-spinner class="spinner" diameter="48" aria-label="Loading" />
        }
    `,
})
export class StudentUnitsPageComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    private readonly linkId = toSignal(
        inject(ActivatedRoute).paramMap.pipe(
            map((params) => params.get('linkId') ?? '')
        ),
        { requireSync: true }
    );

    protected readonly progress = rxResource({
        params: () => this.linkId(),
        stream: ({ params: linkId }) => {
            const request: GetStudentCompletedUnitsRequest = {
                studentId: linkId,
            };
            return forkJoin({
                completed: this.request<GetStudentCompletedUnitsResponse>(
                    'getStudentCompletedUnits',
                    request
                ),
                curriculum:
                    this.request<FullUnitsAndPathsResponse>(
                        'fullUnitsAndPaths'
                    ),
                openClasses: this.loadOpenClasses(),
            });
        },
    });

    protected readonly oak = computed(() => {
        if (!this.progress.hasValue()) return undefined;
        const {
            completed: { student },
            curriculum,
            openClasses,
        } = this.progress.value();
        const oakPaths = toOakPaths(curriculum.paths, curriculum.units);
        return buildStudentOak({
            name: student.name,
            completedUnitIds: student.completed_units ?? [],
            curriculum,
            oakPaths,
            groupOrder: planOak(oakPaths),
            openClasses,
        });
    });

    /** Open classes are a bonus: without them the oak still opens. */
    private loadOpenClasses(): Observable<Map<string, SemesterClass>> {
        return this.request<{ semesters: Array<{ id: string }> }>(
            'semestersAvailableToEnroll'
        ).pipe(
            switchMap(({ semesters }) =>
                this.request<ClassesBySemester>(
                    'classesBySemester',
                    semesters.map(({ id }) => id)
                )
            ),
            map((bySemester) =>
                openClassesByUnit(Object.values(bySemester), Date.now())
            ),
            catchError(() => of(new Map<string, SemesterClass>()))
        );
    }

    private request<T>(name: string, body?: unknown): Observable<T> {
        return requestOrThrow<T>(this.functions, name, body);
    }
}
