import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { UserService } from '@sol/auth/user';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { FamilyProblem } from '@sol/student/domain';
import type {
    GetFamilyResponse,
    SaveFamilyRequest,
    SaveFamilyResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom } from 'rxjs';
import { requestOrThrow } from '../request-or-throw';
import { Answers, isDone } from './answers';
import { FAMILY_SCREENS } from './family-screens';

/** The signed-in family's shared details. Provided on the enroll route. */
@Injectable()
export class FamilyStore {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly user = toSignal(inject(UserService).getUser());

    readonly accountEmail = computed(() => this.user()?.email ?? '');

    /** Keyed by account, so signing in as someone else never shows this one. */
    readonly loaded = rxResource({
        params: () => this.user()?.uid,
        stream: () =>
            requestOrThrow<GetFamilyResponse>(this.functions, 'getFamily'),
    });
    readonly family = computed(() =>
        this.loaded.hasValue() ? this.loaded.value().family : {}
    );
    readonly children = computed(() =>
        this.loaded.hasValue() ? this.loaded.value().children : []
    );
    readonly screens = computed(() =>
        FAMILY_SCREENS.map((screen) => ({
            screen,
            isDone: isDone(screen, this.family()),
        }))
    );
    readonly nextScreen = computed(
        () => this.screens().find((entry) => !entry.isDone)?.screen
    );

    private readonly unsavedState = signal<{
        uid?: string;
        answers: Record<string, Answers>;
    }>({ answers: {} });

    /** Typed but not saved, so going back and forth in a visit loses nothing. */
    unsaved(screenId: string): Answers | undefined {
        const { uid, answers } = this.unsavedState();
        return uid === this.user()?.uid ? answers[screenId] : undefined;
    }

    keepUnsaved(screenId: string, answers: Answers | undefined): void {
        const uid = this.user()?.uid;
        this.unsavedState.update((state) => {
            const { [screenId]: _, ...others } =
                state.uid === uid ? state.answers : {};
            return {
                uid,
                answers: answers ? { ...others, [screenId]: answers } : others,
            };
        });
    }

    /** The problems the server found, if any. Throws when it can't be reached. */
    async save(request: SaveFamilyRequest): Promise<Array<FamilyProblem>> {
        const response = await firstValueFrom(
            requestOrThrow<SaveFamilyResponse>(
                this.functions,
                'saveFamily',
                request
            )
        );
        if ('problems' in response) return response.problems;
        this.loaded.set(response);
        return [];
    }
}
