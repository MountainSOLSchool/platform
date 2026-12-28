import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { map } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class CopyClassEmailsService {
    readonly #functionsApi = inject(FirebaseFunctionsService);

    getClassEmails({
        classId,
        semesterId,
    }: {
        classId: string;
        semesterId: string;
    }) {
        return requestOrThrow<{ list: Array<string> }>(
            this.#functionsApi,
            `emails?classId=${classId}&semesterId=${semesterId}`
        ).pipe(map(({ list }) => list));
    }
}
