import { inject, linkedSignal, Signal, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { FamilyProblem } from '@sol/student/domain';

/** Saves a screen and moves on, or says it couldn't. */
export function savingScreen(screenKey: Signal<string | undefined>) {
    const router = inject(Router);
    const isSaving = signal(false);
    const couldNotSave = linkedSignal({
        source: screenKey,
        computation: () => false,
    });
    return {
        isSaving: isSaving.asReadonly(),
        couldNotSave: couldNotSave.asReadonly(),
        async saveThenGo(
            save: () => Promise<Array<FamilyProblem>>,
            whereNext: () => Array<string>
        ): Promise<void> {
            couldNotSave.set(false);
            isSaving.set(true);
            try {
                // The page has checked already, so a refusal is unexpected.
                const problems = await save();
                if (problems.length > 0) {
                    throw new Error('Refused by the server');
                }
                await router.navigate(whereNext());
            } catch {
                couldNotSave.set(true);
            } finally {
                isSaving.set(false);
            }
        },
    };
}
