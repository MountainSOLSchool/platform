import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    linkedSignal,
    output,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import type { Suggestion } from './suggest-units';

interface Choice {
    unitId: string;
    name: string;
    reason?: string;
    isChosen: boolean;
}

/** Staff say what one past class taught. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-choose-units',
    imports: [
        MatButton,
        MatCheckbox,
        MatFormField,
        MatLabel,
        MatOption,
        MatSelect,
    ],
    template: `
        <h3>What did {{ className() }} teach?</h3>
        @if (suggestions().length) {
            <p class="soft">
                These are only suggestions. Please check them. Nothing is saved
                until you do.
            </p>
        }
        <ul>
            @for (choice of choices(); track choice.unitId) {
                <li>
                    <mat-checkbox
                        [checked]="choice.isChosen"
                        [disabled]="isSaving()"
                        (change)="choose(choice.unitId, $event.checked)"
                        >{{ choice.name }}</mat-checkbox
                    >
                    <span class="soft">{{ choice.reason }}</span>
                </li>
            }
        </ul>
        <mat-form-field subscriptSizing="dynamic">
            <mat-label>Add another unit</mat-label>
            <mat-select
                [value]="undefined"
                [disabled]="isSaving()"
                (valueChange)="add($event)"
            >
                @for (unit of others(); track unit.id) {
                    <mat-option [value]="unit.id">{{ unit.name }}</mat-option>
                }
            </mat-select>
        </mat-form-field>
        <div class="actions">
            <button
                mat-flat-button
                type="button"
                [disabled]="!chosen().length || isSaving()"
                (click)="saved.emit(chosen())"
            >
                Save, then mark students
            </button>
            <button
                mat-stroked-button
                type="button"
                [disabled]="isSaving()"
                (click)="saved.emit([])"
            >
                It taught no units
            </button>
        </div>
    `,
    styles: `
        :host {
            display: block;
            padding: 1rem;
            border-radius: 12px;
            background: #eef2ec;
        }
        h3,
        p {
            margin: 0;
        }
        ul {
            margin: 0.5rem 0 1rem;
            padding: 0;
            list-style: none;
        }
        li {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 0 1rem;
            min-height: 48px;
            border-bottom: 1px solid #d5dfd0;
        }
        mat-form-field {
            width: 100%;
        }
        .soft {
            color: #4b5a45;
        }
        /* In line with the unit's name when it wraps under it. */
        li .soft {
            margin: 0 0 0.5rem 44px;
        }
        @media (min-width: 620px) {
            li .soft {
                margin: 0;
            }
        }
        .actions {
            display: flex;
            flex-wrap: wrap;
            gap: 0.75rem;
            margin-top: 1rem;
        }
    `,
})
export class ChooseUnitsComponent {
    readonly className = input.required<string>();
    readonly suggestions = input.required<ReadonlyArray<Suggestion>>();
    readonly units =
        input.required<ReadonlyArray<{ id: string; name: string }>>();
    readonly isSaving = input(false);
    /** The chosen units, or none when it taught none. */
    readonly saved = output<Array<string>>();

    protected readonly choices = linkedSignal(() =>
        this.suggestions().map(
            ({ wasTaughtBefore, ...suggestion }): Choice => ({
                ...suggestion,
                isChosen: wasTaughtBefore,
            })
        )
    );
    protected readonly chosen = computed(() =>
        this.choices()
            .filter(({ isChosen }) => isChosen)
            .map(({ unitId }) => unitId)
    );
    protected readonly others = computed(() => {
        const shown = new Set(this.choices().map(({ unitId }) => unitId));
        return this.units().filter(({ id }) => !shown.has(id));
    });

    protected choose(unitId: string, isChosen: boolean): void {
        this.choices.update((choices) =>
            choices.map((choice) =>
                choice.unitId === unitId ? { ...choice, isChosen } : choice
            )
        );
    }

    protected add(unitId: string): void {
        const unit = this.units().find(({ id }) => id === unitId);
        if (!unit) return;
        this.choices.update((choices) => [
            ...choices,
            { unitId, name: unit.name, isChosen: true },
        ]);
    }
}
