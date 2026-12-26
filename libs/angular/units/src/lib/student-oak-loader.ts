import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import type { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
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
import { CurriculumLoader } from './curriculum-loader';
import { toOakPaths } from './utilities/curriculum';
import { planOak } from './utilities/oak-picture';
import { openClassesByUnit } from './utilities/open-classes';
import { shareForAWhile } from './utilities/share-for-a-while';
import { buildStudentOak, type StudentOak } from './utilities/student-oak';

type ClassesBySemester = Record<
    string,
    { classes: Array<SemesterClass>; groups: Array<SemesterClassGroup> }
>;

@Injectable({ providedIn: 'root' })
export class StudentOakLoader {
    private readonly functions = inject(FirebaseFunctionsService);

    private readonly curriculum = inject(CurriculumLoader).curriculum;

    /** Open classes are a bonus: without them the oak still opens. */
    private readonly openClasses = shareForAWhile(() =>
        this.request<{
            semesters: Array<{ id: string }>;
        }>('semestersAvailableToEnroll').pipe(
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
        )
    );

    /** By the student's private link, not their own ID. */
    load(linkId: string): Observable<StudentOak> {
        const request: GetStudentCompletedUnitsRequest = { studentId: linkId };
        return forkJoin({
            completed: this.request<GetStudentCompletedUnitsResponse>(
                'getStudentCompletedUnits',
                request
            ),
            curriculum: this.curriculum,
            openClasses: this.openClasses,
        }).pipe(
            map(({ completed: { student }, curriculum, openClasses }) => {
                const oakPaths = toOakPaths(curriculum.paths, curriculum.units);
                return buildStudentOak({
                    name: student.name,
                    completedUnitIds: student.completed_units ?? [],
                    curriculum,
                    oakPaths,
                    groupOrder: planOak(oakPaths),
                    openClasses,
                });
            })
        );
    }

    private request<T>(name: string, body?: unknown): Observable<T> {
        return requestOrThrow<T>(this.functions, name, body);
    }
}
