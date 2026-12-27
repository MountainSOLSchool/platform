import { computed, inject, Injectable, Injector } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type { SemesterClass } from '@sol/classes/domain';
import { from, map, switchMap } from 'rxjs';
import { FamilyStore } from '../details/family.store';

/**
 * Which classes teach a child their next units. Only for children who have
 * learned something already: a new child is ready for nearly everything. It's
 * extra, so if the units can't load, nothing shows.
 */
@Injectable()
export class UnitReadiness {
    private readonly injector = inject(Injector);
    private readonly family = inject(FamilyStore);

    private readonly learners = computed(() =>
        this.family
            .children()
            .filter(({ completedUnitIds }) => completedUnitIds?.length)
    );

    private readonly curriculum = rxResource({
        params: () => this.learners().length > 0 || undefined,
        // Most families enrolling don't need this, so they don't download it.
        stream: () =>
            from(import('@sol/angular/units')).pipe(
                switchMap(({ CurriculumLoader, readyUnitTitles }) =>
                    this.injector
                        .get(CurriculumLoader)
                        .curriculum.pipe(
                            map(({ units }) => ({ units, readyUnitTitles }))
                        )
                )
            ),
    });

    readyFor({
        id,
        unitIds = [],
    }: SemesterClass): Array<{ firstName: string; units: string }> {
        if (!this.curriculum.hasValue()) return [];
        const { units, readyUnitTitles } = this.curriculum.value();
        return this.learners()
            .filter(({ enrolledClassIds }) => !enrolledClassIds.includes(id))
            .map(({ firstName, completedUnitIds }) => ({
                firstName,
                units: readyUnitTitles(
                    unitIds,
                    new Set(completedUnitIds),
                    units
                ).join(', '),
            }))
            .filter(({ units }) => units);
    }
}
