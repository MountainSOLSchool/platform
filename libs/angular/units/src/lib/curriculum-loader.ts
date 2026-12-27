import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';
import { shareForAWhile } from './utilities/share-for-a-while';

/** Every path and unit. They rarely change, so one answer does for a while. */
@Injectable({ providedIn: 'root' })
export class CurriculumLoader {
    private readonly functions = inject(FirebaseFunctionsService);

    readonly curriculum = shareForAWhile(() =>
        requestOrThrow<FullUnitsAndPathsResponse>(
            this.functions,
            'fullUnitsAndPaths'
        )
    );
}
