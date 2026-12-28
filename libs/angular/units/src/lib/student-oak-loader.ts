import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    GetStudentCompletedUnitsRequest,
    GetStudentCompletedUnitsResponse,
} from '@sol/ts/firebase/api-types';
import { forkJoin, map, type Observable } from 'rxjs';
import { CurriculumLoader } from './curriculum-loader';
import { OpenClassesLoader } from './open-classes-loader';
import { toOakPaths } from './utilities/curriculum';
import { planOak } from './utilities/oak-picture';
import { buildStudentOak, type StudentOak } from './utilities/student-oak';

@Injectable({ providedIn: 'root' })
export class StudentOakLoader {
    private readonly functions = inject(FirebaseFunctionsService);

    private readonly curriculum = inject(CurriculumLoader).curriculum;

    private readonly openClasses = inject(OpenClassesLoader).openClasses;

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
