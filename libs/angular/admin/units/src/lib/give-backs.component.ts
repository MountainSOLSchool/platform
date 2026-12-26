import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    model,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';
import { formatDate, type GiveBack } from './progress';

/** Units that can be done more than once, each time for one path. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-give-backs',
    imports: [
        MatButton,
        MatFormField,
        MatIcon,
        MatIconButton,
        MatLabel,
        MatOption,
        MatSelect,
    ],
    template: `
        <h2>Give-back electives</h2>
        <p>
            Students can do these more than once. Each time counts for one path.
        </p>
        @for (unit of units(); track unit.id) {
            <section [attr.aria-label]="unit.name">
                <h3>{{ unit.name }}</h3>
                @for (done of unit.done; track done.key) {
                    <div class="row">
                        <span>{{ formatDate(done.recordedDate) }}</span>
                        <mat-form-field subscriptSizing="dynamic">
                            <mat-label>For path</mat-label>
                            <mat-select
                                [value]="done.appliedToPath"
                                [disabled]="disabled()"
                                (valueChange)="apply(done, $event)"
                            >
                                @for (path of unit.paths; track path) {
                                    <mat-option [value]="path">{{
                                        path
                                    }}</mat-option>
                                }
                            </mat-select>
                        </mat-form-field>
                        <button
                            mat-icon-button
                            type="button"
                            [disabled]="disabled()"
                            [attr.aria-label]="
                                'Remove ' +
                                unit.name +
                                ' on ' +
                                formatDate(done.recordedDate)
                            "
                            (click)="remove(done)"
                        >
                            <mat-icon>delete</mat-icon>
                        </button>
                    </div>
                } @empty {
                    <p class="none">Not done yet</p>
                }
                <button
                    mat-button
                    type="button"
                    [disabled]="disabled()"
                    [attr.aria-label]="'Add ' + unit.name"
                    (click)="add(unit.id)"
                >
                    <mat-icon>add</mat-icon> Add for today
                </button>
            </section>
        }
    `,
    styles: `
        h2 {
            margin: 1.5rem 0 0;
        }
        h3 {
            margin: 1rem 0 0.5rem;
            font-size: 1rem;
        }
        p {
            margin: 0;
        }
        .row {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            margin-bottom: 0.5rem;
        }
        mat-form-field {
            flex: 0 1 220px;
            min-width: 0;
        }
        .none {
            color: var(--sol-on-surface-variant);
        }
    `,
})
export class GiveBacksComponent {
    readonly curriculum = input.required<FullUnitsAndPathsResponse>();
    readonly giveBacks = model.required<ReadonlyArray<GiveBack>>();
    readonly disabled = input(false);

    protected readonly formatDate = formatDate;

    protected readonly units = computed(() => {
        const { paths, units } = this.curriculum();
        return Object.values(units)
            .filter(({ isRepeatable }) => isRepeatable)
            .map(({ id, name }) => ({
                id,
                name,
                done: this.giveBacks().filter(({ unitId }) => unitId === id),
                paths: paths
                    .filter((path) =>
                        [
                            path.unitIds,
                            ...path.electives.map(({ unitIds }) => unitIds),
                        ].some((ids) => ids.includes(id))
                    )
                    .map((path) => path.name),
            }));
    });

    protected add(unitId: string): void {
        this.giveBacks.update((giveBacks) => [
            ...giveBacks,
            {
                key: crypto.randomUUID(),
                unitId,
                recordedDate: new Date().toISOString(),
            },
        ]);
    }

    protected apply({ key }: GiveBack, appliedToPath: string): void {
        this.giveBacks.update((giveBacks) =>
            giveBacks.map((giveBack) =>
                giveBack.key === key ? { ...giveBack, appliedToPath } : giveBack
            )
        );
    }

    protected remove({ key }: GiveBack): void {
        this.giveBacks.update((giveBacks) =>
            giveBacks.filter((giveBack) => giveBack.key !== key)
        );
    }
}
