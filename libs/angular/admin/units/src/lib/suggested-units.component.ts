import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    linkedSignal,
    output,
    type ResourceRef,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { requestOrThrow } from '@sol/angular/request';
import { schoolDay } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    ChangeCompletedUnitsRequest,
    SetUnitsNotLearnedRequest,
    UnitSummary,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom } from 'rxjs';
import type { AllClasses } from './past-classes-loader';
import {
    type SuggestedUnit,
    suggestedForStudent,
} from './suggested-for-student';

type Answer = 'learned' | 'notLearned';

interface State {
    isSaving: boolean;
    /** The last answer, which can be taken back. */
    last?: { unit: SuggestedUnit; answer: Answer };
    hasFailed?: boolean;
}

/** Asks about units from a student's past classes. Each answer saves right away. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-suggested-units',
    imports: [MatButton],
    template: `
        @if (all().error()) {
            <div role="alert">
                We couldn't check their past classes for units to suggest.
                <button mat-button type="button" (click)="all().reload()">
                    Try again
                </button>
            </div>
        }
        @if (suggested().length) {
            <h3>Suggested from their classes</h3>
            <p>These classes taught a unit that isn't recorded yet.</p>
            <ul>
                @for (unit of suggested(); track unit.unitId) {
                    <li>
                        <div>
                            <strong>{{ unit.name }}</strong>
                            <span>{{ unit.from }}</span>
                        </div>
                        <div class="answers">
                            <button
                                mat-stroked-button
                                type="button"
                                [disabled]="isBusy()"
                                [attr.aria-label]="'Learned ' + unit.name"
                                (click)="answer(unit, 'learned')"
                            >
                                Learned it
                            </button>
                            <button
                                mat-button
                                type="button"
                                [disabled]="isBusy()"
                                attr.aria-label="Didn't learn {{ unit.name }}"
                                (click)="answer(unit, 'notLearned')"
                            >
                                Didn't learn it
                            </button>
                        </div>
                    </li>
                }
            </ul>
        }
        <div role="status">
            @if (state().last; as last) {
                {{ last.unit.name }}:
                {{
                    last.answer === 'learned'
                        ? 'saved as learned.'
                        : 'saved as not learned.'
                }}
                <button
                    mat-button
                    type="button"
                    [disabled]="isBusy()"
                    (click)="undo(last)"
                >
                    Undo
                </button>
            }
        </div>
        @if (state().hasFailed) {
            <p class="problem" role="alert">
                We couldn't save that. The class may have changed since you
                opened this page, so we've loaded it again. If the unit is still
                listed, please try again.
            </p>
        }
    `,
    styles: `
        :host {
            display: block;
            max-width: 800px;
        }
        h3 {
            margin: 1rem 0 0;
        }
        p {
            margin: 0;
        }
        ul {
            margin: 0.5rem 0;
            padding: 0 1rem;
            border-radius: 12px;
            background: #eef2ec;
            list-style: none;
        }
        li {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 0.25rem 1rem;
            padding: 0.75rem 0;
        }
        li + li {
            border-top: 1px solid #d5dfd0;
        }
        li strong,
        li span {
            display: block;
        }
        li > :first-child {
            flex: 1 1 240px;
        }
        li > :first-child span {
            color: #4b5a45;
        }
        .problem {
            color: var(--sol-error);
        }
    `,
})
export class SuggestedUnitsComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    readonly studentId = input.required<string>();
    /** What's saved for the student. */
    readonly learned = input.required<ReadonlyArray<string>>();
    readonly units = input.required<Readonly<Record<string, UnitSummary>>>();
    /** Kept by the page, so it's loaded once and not for each student. */
    readonly all = input.required<ResourceRef<AllClasses | undefined>>();
    readonly disabled = input(false);
    /** The unit was added to what the student has, or taken away again. */
    readonly learnedChange = output<{ unitId: string; isLearned: boolean }>();

    protected readonly state = linkedSignal<string, State>({
        source: this.studentId,
        computation: () => ({ isSaving: false }),
    });
    readonly isSaving = computed(() => this.state().isSaving);
    protected readonly isBusy = computed(
        () => this.disabled() || this.isSaving()
    );
    protected readonly suggested = computed(() => {
        const all = this.all();
        const classes = all.hasValue() ? all.value() : undefined;
        return classes
            ? suggestedForStudent(
                  this.studentId(),
                  this.learned(),
                  classes,
                  this.units(),
                  schoolDay(Date.now())
              )
            : [];
    });

    protected async answer(unit: SuggestedUnit, answer: Answer): Promise<void> {
        if (await this.save(unit, answer, true)) {
            this.state.set({ isSaving: false, last: { unit, answer } });
        }
    }

    protected async undo({
        unit,
        answer,
    }: NonNullable<State['last']>): Promise<void> {
        if (await this.save(unit, answer, false)) {
            this.state.set({ isSaving: false });
        }
    }

    private async save(
        { unitId, classes }: SuggestedUnit,
        answer: Answer,
        isAnswered: boolean
    ): Promise<boolean> {
        const studentId = this.studentId();
        this.state.update(({ last }) => ({ isSaving: true, last }));
        try {
            if (answer === 'learned') {
                const change: ChangeCompletedUnitsRequest = {
                    changes: [
                        {
                            studentId,
                            add: isAnswered ? [unitId] : [],
                            remove: isAnswered ? [] : [unitId],
                        },
                    ],
                };
                await this.request('changeCompletedUnits', change);
            } else {
                const notLearned: SetUnitsNotLearnedRequest = {
                    studentId,
                    unitId,
                    classes,
                    isNotLearned: isAnswered,
                };
                await this.request('setUnitsNotLearned', notLearned);
            }
        } catch {
            this.state.update(({ last }) => ({
                isSaving: false,
                last,
                hasFailed: true,
            }));
            // The server refuses if the student or unit was taken off the class.
            this.all().reload();
            return false;
        }
        if (answer === 'learned') {
            this.learnedChange.emit({ unitId, isLearned: isAnswered });
        } else {
            this.remember(studentId, unitId, classes, isAnswered);
        }
        return true;
    }

    private remember(
        studentId: string,
        unitId: string,
        classes: SuggestedUnit['classes'],
        isNotLearned: boolean
    ): void {
        this.all().update(
            (all) =>
                all && {
                    ...all,
                    classes: all.classes.map((c) => {
                        const isAnswered = classes.some(
                            ({ semesterId, classId }) =>
                                semesterId === c.semesterId && classId === c.id
                        );
                        if (!isAnswered) return c;
                        const others = (c.notLearned[unitId] ?? []).filter(
                            (id) => id !== studentId
                        );
                        return {
                            ...c,
                            notLearned: {
                                ...c.notLearned,
                                [unitId]: isNotLearned
                                    ? [...others, studentId]
                                    : others,
                            },
                        };
                    }),
                }
        );
    }

    private request(name: string, body: unknown): Promise<unknown> {
        return firstValueFrom(requestOrThrow(this.functions, name, body));
    }
}
