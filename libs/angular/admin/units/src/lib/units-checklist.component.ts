import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    output,
} from '@angular/core';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import type {
    FullUnitsAndPathsResponse,
    UnitSummary,
} from '@sol/ts/firebase/api-types';
import type { Progress } from './progress';

/** Units by path, to check off. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-units-checklist',
    imports: [MatCheckbox, MatIcon, MatTooltip],
    template: `
        @for (path of paths(); track path.id) {
            <section [attr.aria-label]="path.name">
                <h2>{{ path.name }}</h2>
                @for (group of path.groups; track $index) {
                    @if (group.name) {
                        <h3>{{ group.name }}</h3>
                    }
                    <ul>
                        @for (unit of group.units; track unit.id) {
                            <li>
                                @if (unit.isRepeatable) {
                                    <span class="give-back">
                                        <mat-icon aria-hidden="true">{{
                                            isApplied(unit.id, path.name)
                                                ? 'check_circle'
                                                : 'radio_button_unchecked'
                                        }}</mat-icon>
                                        <span>
                                            {{ unit.name }}
                                            <small>{{
                                                isApplied(unit.id, path.name)
                                                    ? 'Done for this path'
                                                    : 'Record it under Give-back electives'
                                            }}</small>
                                        </span>
                                    </span>
                                } @else {
                                    <mat-checkbox
                                        [checked]="
                                            progress().unitIds.includes(unit.id)
                                        "
                                        [disabled]="disabled()"
                                        [matTooltip]="unit.description"
                                        matTooltipPosition="right"
                                        (change)="
                                            unitChange.emit({
                                                unitId: unit.id,
                                                isComplete: $event.checked,
                                            })
                                        "
                                        >{{ unit.name }}</mat-checkbox
                                    >
                                }
                            </li>
                        }
                    </ul>
                }
            </section>
        }
    `,
    styles: `
        :host {
            display: grid;
            grid-template-columns: repeat(
                auto-fill,
                minmax(min(100%, 340px), 1fr)
            );
            gap: 1rem 2rem;
        }
        h2 {
            margin: 1rem 0 0;
        }
        h3 {
            margin: 0.75rem 0 0;
            font-size: 1rem;
        }
        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }
        .give-back {
            display: flex;
            gap: 0.5rem;
            padding: 0.5rem 0.5rem 0.5rem 0.5rem;
        }
        .give-back mat-icon {
            flex: none;
            color: var(--sol-primary);
        }
        small {
            display: block;
            color: var(--sol-on-surface-variant);
        }
    `,
})
export class UnitsChecklistComponent {
    readonly curriculum = input.required<FullUnitsAndPathsResponse>();
    readonly progress = input.required<Progress>();
    /** Only these units, or all of them. */
    readonly only = input<ReadonlyArray<string>>();
    readonly disabled = input(false);
    readonly unitChange = output<{ unitId: string; isComplete: boolean }>();

    protected readonly paths = computed(() => {
        const { paths, units } = this.curriculum();
        const only = this.only();
        const find = (ids: ReadonlyArray<string>): Array<UnitSummary> =>
            [...new Set(ids)]
                .filter((id) => units[id] && (!only || only.includes(id)))
                .map((id) => units[id]);

        return paths
            .map(({ id, name, unitIds, electives }) => ({
                id,
                name,
                groups: [
                    {
                        name: '',
                        units: find(unitIds).sort((a, b) =>
                            a.name.localeCompare(b.name)
                        ),
                    },
                    ...electives.map((elective) => ({
                        name: elective.name,
                        units: find(elective.unitIds),
                    })),
                ].filter((group) => group.units.length > 0),
            }))
            .filter(({ groups }) => groups.length > 0)
            .sort(
                (a, b) =>
                    Number(b.name === 'Ranger') - Number(a.name === 'Ranger')
            );
    });

    protected isApplied(unitId: string, pathName: string): boolean {
        return this.progress().giveBacks.some(
            (giveBack) =>
                giveBack.unitId === unitId &&
                giveBack.appliedToPath === pathName
        );
    }
}
