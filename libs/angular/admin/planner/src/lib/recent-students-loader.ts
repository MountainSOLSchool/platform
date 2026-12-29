import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { AllCompletedUnitsResponse } from '@sol/ts/firebase/api-types';
import { forkJoin, map, type Observable } from 'rxjs';

/** What everyone with a class in these semesters has learned. */
@Injectable({ providedIn: 'root' })
export class RecentStudentsLoader {
    private readonly functions = inject(FirebaseFunctionsService);

    load(
        semesterIds: ReadonlyArray<string>
    ): Observable<Array<ReadonlySet<string>>> {
        return forkJoin({
            all: requestOrThrow<AllCompletedUnitsResponse>(
                this.functions,
                'allCompletedUnits'
            ),
            semesters: forkJoin(
                semesterIds.map((semesterId) =>
                    requestOrThrow<{
                        classes: Array<{ studentIds?: Array<string> }>;
                    }>(this.functions, 'classes', { query: { semesterId } })
                )
            ),
        }).pipe(
            map(({ all, semesters }) => {
                const recent = new Set(
                    semesters.flatMap(({ classes }) =>
                        classes.flatMap(({ studentIds = [] }) => studentIds)
                    )
                );
                return all.students
                    .filter(({ studentId }) => recent.has(studentId))
                    .map(({ unitIds }) => new Set(unitIds));
            })
        );
    }
}
