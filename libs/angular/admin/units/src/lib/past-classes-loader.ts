import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { forkJoin, map, type Observable, of, switchMap } from 'rxjs';
import { newestFirst } from './newest-first';
import type { PastClass } from './past-classes';

export interface AllClasses {
    /** Newest first. */
    semesters: Array<{ id: string; name: string }>;
    classes: Array<PastClass>;
}

/** Every class there has been, with who was in it. */
@Injectable({ providedIn: 'root' })
export class PastClassesLoader {
    private readonly functions = inject(FirebaseFunctionsService);

    load(): Observable<AllClasses> {
        return requestOrThrow<{
            semesters: Array<{ id: string; name: string; archived: boolean }>;
        }>(this.functions, 'historicalSemesters').pipe(
            map(({ semesters }) =>
                semesters
                    .filter(({ archived }) => !archived)
                    .sort((a, b) => newestFirst(a.id, b.id))
            ),
            switchMap((semesters) =>
                (semesters.length
                    ? forkJoin(semesters.map(({ id }) => this.classesIn(id)))
                    : of([])
                ).pipe(map((found) => ({ semesters, classes: found.flat() })))
            )
        );
    }

    private classesIn(semesterId: string): Observable<Array<PastClass>> {
        return requestOrThrow<{
            classes: Array<Omit<PastClass, 'semesterId'>>;
        }>(this.functions, 'getClassesForAdmin', { semesterId }).pipe(
            map(({ classes }) => classes.map((c) => ({ ...c, semesterId })))
        );
    }
}
