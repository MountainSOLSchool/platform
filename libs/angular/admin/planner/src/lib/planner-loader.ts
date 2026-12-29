import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { CurriculumLoader } from '@sol/angular/units';
import { semesterAt } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { UnitPlanResponse } from '@sol/ts/firebase/api-types';
import { forkJoin, map, switchMap } from 'rxjs';
import { fullName } from './ask-teachers';
import { RecentStudentsLoader } from './recent-students-loader';
import { currentSemester } from './two-year-map';

const SEMESTERS_AHEAD = [1, 2, 3, 4];
const PAST_YEAR = [3, 2, 1, 0];

/** What the pages that plan one of the next four semesters start from. */
@Injectable({ providedIn: 'root' })
export class PlannerLoader {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly curriculum = inject(CurriculumLoader).curriculum;
    private readonly recentStudents = inject(RecentStudentsLoader);

    load() {
        return this.request<{ activeSemesterId?: string }>(
            'historicalSemesters'
        ).pipe(
            map(({ activeSemesterId }) =>
                currentSemester(activeSemesterId, new Date())
            ),
            switchMap((now) =>
                forkJoin({
                    curriculum: this.curriculum,
                    plan: this.request<UnitPlanResponse>('unitPlan').pipe(
                        map(({ plan }) => plan)
                    ),
                    students: this.loadStudents(
                        PAST_YEAR.map((ago) => semesterAt(now - ago).id)
                    ),
                }).pipe(
                    map((loaded) => ({
                        ...loaded,
                        semesters: SEMESTERS_AHEAD.map((ahead) =>
                            semesterAt(now + ahead)
                        ),
                    }))
                )
            )
        );
    }

    private loadStudents(semesterIds: Array<string>) {
        return forkJoin({
            recent: this.recentStudents.load(semesterIds),
            all: this.request<{
                students: Array<{
                    id: string;
                    first_name?: string;
                    last_name?: string;
                }>;
            }>('allStudents', { fields: ['id', 'first_name', 'last_name'] }),
        }).pipe(
            map(({ recent, all }) => {
                const names = new Map(
                    all.students.map(({ id, first_name, last_name }) => [
                        id,
                        fullName({
                            firstName: first_name,
                            lastName: last_name,
                        }),
                    ])
                );
                return recent.flatMap((student) => {
                    const name = names.get(student.id);
                    return name ? [{ ...student, name }] : [];
                });
            })
        );
    }

    private request<T>(name: string, body?: unknown) {
        return requestOrThrow<T>(this.functions, name, body);
    }
}
