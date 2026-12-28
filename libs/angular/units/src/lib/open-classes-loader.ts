import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import type { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { catchError, map, type Observable, of, switchMap } from 'rxjs';
import { openClassesByUnit } from './utilities/open-classes';
import { shareForAWhile } from './utilities/share-for-a-while';

type ClassesBySemester = Record<
    string,
    { classes: Array<SemesterClass>; groups: Array<SemesterClassGroup> }
>;

/** For each unit, a class that teaches it and can be joined now. */
@Injectable({ providedIn: 'root' })
export class OpenClassesLoader {
    private readonly functions = inject(FirebaseFunctionsService);

    /** Open classes are a bonus: without them, there are just none to show. */
    readonly openClasses = shareForAWhile(() =>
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

    private request<T>(name: string, body?: unknown): Observable<T> {
        return requestOrThrow<T>(this.functions, name, body);
    }
}
