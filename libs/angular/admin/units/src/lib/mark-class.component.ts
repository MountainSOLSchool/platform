import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    linkedSignal,
    output,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    ChangeCompletedUnitsRequest,
    ChangeCompletedUnitsResponse,
    CompletedUnitsChange,
    GetCompletedUnitsResponse,
    UnitSummary,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, forkJoin, map, of } from 'rxjs';
import {
    count,
    learnedUnits,
    type Marks,
    setMarked,
    toChanges,
    toUndo,
} from './mark-class';

type SaveState =
    'idle' | 'saving' | 'saved' | 'saveFailed' | 'undone' | 'undoFailed';

/** Marks what a class taught for everyone in it. Only ever adds units. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-mark-class',
    imports: [
        MatButton,
        MatCheckbox,
        MatFormField,
        MatLabel,
        MatOption,
        MatProgressSpinner,
        MatSelect,
    ],
    template: `
        <h2>Everyone in {{ title() }}</h2>
        @if (students().length === 0) {
            <p>Nobody is in this class.</p>
        } @else if (learned.error()) {
            <div role="alert">
                <p>We couldn't load what this class has learned.</p>
                <button mat-button type="button" (click)="learned.reload()">
                    Try again
                </button>
            </div>
        } @else if (learned.value(); as learned) {
            @if (classToFinish()) {
                <p class="soft">
                    @if (isFinished()) {
                        This class's units are marked. You can still change
                        them.
                    } @else if (hasChanges()) {
                        @if (unlearned().length) {
                            Nobody has {{ unlearned().join(', ') }} yet, so this
                            class stays on the dashboard after you save.
                        } @else {
                            This class has ended. Saving takes it off the
                            dashboard.
                        }
                    } @else if (unlearned().length) {
                        This class has ended, and nobody has
                        {{ unlearned().join(', ') }} yet. Mark who learned
                        {{ unlearned().length === 1 ? 'it' : 'them' }}, or tap
                        Nobody else learned these.
                    } @else {
                        This class has ended. Mark anyone who's missing, or tap
                        Nobody else learned these.
                    }
                </p>
            }
            @for (unit of taught(); track unit.id) {
                <section [attr.aria-labelledby]="'unit-' + unit.id">
                    <div class="unit">
                        <h3 [id]="'unit-' + unit.id">{{ unit.name }}</h3>
                        @if (canLearn(unit.id).length; as some) {
                            <button
                                mat-stroked-button
                                type="button"
                                [disabled]="isSaving()"
                                [attr.aria-describedby]="'unit-' + unit.id"
                                (click)="markEveryone(unit.id)"
                            >
                                {{
                                    isEveryoneMarked(unit.id)
                                        ? 'Clear everyone'
                                        : 'Mark everyone'
                                }}
                            </button>
                        }
                    </div>
                    <ul>
                        @for (student of students(); track student.id) {
                            <li>
                                @if (learned.get(student.id)?.has(unit.id)) {
                                    <mat-checkbox checked disabled>{{
                                        student.name
                                    }}</mat-checkbox>
                                    <span class="soft">Already learned</span>
                                } @else {
                                    <mat-checkbox
                                        [checked]="
                                            !!marks()
                                                .get(unit.id)
                                                ?.has(student.id)
                                        "
                                        [disabled]="isSaving()"
                                        (change)="
                                            mark(
                                                unit.id,
                                                [student.id],
                                                $event.checked
                                            )
                                        "
                                        >{{ student.name }}</mat-checkbox
                                    >
                                }
                            </li>
                        }
                    </ul>
                </section>
            }
            @if (giveBacks().length) {
                <p class="soft">
                    This class also teaches {{ giveBacks().join(', ') }}. A
                    give-back counts toward one path, so record it for each
                    student.
                </p>
            }
            <mat-form-field subscriptSizing="dynamic">
                <mat-label>Add another unit this class taught</mat-label>
                <mat-select
                    [value]="undefined"
                    [disabled]="isSaving()"
                    (valueChange)="addUnit($event)"
                >
                    @for (unit of otherUnits(); track unit.id) {
                        <mat-option [value]="unit.id">{{
                            unit.name
                        }}</mat-option>
                    }
                </mat-select>
            </mat-form-field>

            <div class="save-bar">
                @if (problem(); as problem) {
                    <p class="problem" role="alert">{{ problem }}</p>
                }
                <div class="actions">
                    <button
                        mat-flat-button
                        type="button"
                        [disabled]="!hasChanges() || isSaving()"
                        (click)="save()"
                    >
                        {{ saveLabel() }}
                    </button>
                    @if (hasChanges() && !isSaving()) {
                        <button mat-button type="button" (click)="clear()">
                            Clear
                        </button>
                    } @else if (canFinish() && !isSaving()) {
                        <button
                            mat-stroked-button
                            type="button"
                            (click)="save()"
                        >
                            Nobody else learned these
                        </button>
                    }
                    <span role="status">{{ message() }}</span>
                    @if (canUndo() && !isSaving()) {
                        <button mat-button type="button" (click)="undo()">
                            Undo
                        </button>
                    }
                </div>
            </div>
        } @else {
            <mat-spinner diameter="40" aria-label="Loading the class" />
        }
    `,
    styleUrls: ['./save-bar.css'],
    styles: `
        :host {
            display: block;
            max-width: 640px;
            padding-bottom: 9rem;
        }
        .unit {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem 1rem;
            margin-top: 1.5rem;
        }
        h3 {
            margin: 0;
        }
        ul {
            margin: 0.5rem 0 0;
            padding: 0;
            list-style: none;
        }
        li {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            min-height: 48px;
            border-bottom: 1px solid var(--sol-disabled-bg, #e5e7eb);
        }
        .soft {
            color: var(--sol-on-surface-variant);
        }
        mat-form-field {
            width: 100%;
            margin-top: 1.5rem;
        }
    `,
})
export class MarkClassComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    // Not required: the page reads `hasChanges` before these are set.
    readonly title = input('');
    readonly students = input<ReadonlyArray<{ id: string; name: string }>>([]);
    /** What the class was set up to teach. */
    readonly unitIds = input<ReadonlyArray<string>>([]);
    readonly units = input<Readonly<Record<string, UnitSummary>>>({});
    /** Set once the class has ended, when staff can say they're done with it. */
    readonly classToFinish = input<{ semesterId: string; classId: string }>();
    readonly isFinished = input(false);
    readonly finishedChange = output<boolean>();

    private readonly studentIds = computed(
        () => this.students().map(({ id }) => id),
        { equal: (a, b) => a.join() === b.join() }
    );

    protected readonly learned = rxResource({
        params: () => this.studentIds(),
        stream: ({ params: ids }) =>
            ids.length
                ? forkJoin(
                      ids.map((studentId) =>
                          requestOrThrow<GetCompletedUnitsResponse>(
                              this.functions,
                              'getCompletedUnits',
                              { studentId }
                          ).pipe(
                              map(
                                  (response) =>
                                      [
                                          studentId,
                                          learnedUnits(response),
                                      ] as const
                              )
                          )
                      )
                  ).pipe(map((entries) => new Map(entries)))
                : of(new Map<string, Set<string>>()),
    });

    private readonly added = linkedSignal<
        ReadonlyArray<string>,
        ReadonlyArray<string>
    >({ source: this.unitIds, computation: () => [] });

    private readonly shown = computed(() =>
        [...new Set([...this.unitIds(), ...this.added()])].flatMap((id) => {
            const unit = this.units()[id];
            return unit ? [unit] : [];
        })
    );
    protected readonly taught = computed(() =>
        this.shown().filter(({ isRepeatable }) => !isRepeatable)
    );
    protected readonly giveBacks = computed(() =>
        this.shown()
            .filter(({ isRepeatable }) => isRepeatable)
            .map(({ name }) => name)
    );
    protected readonly otherUnits = computed(() => {
        const shown = new Set(this.shown().map(({ id }) => id));
        return Object.values(this.units())
            .filter(({ id, isRepeatable }) => !isRepeatable && !shown.has(id))
            .sort((a, b) => a.name.localeCompare(b.name));
    });

    protected readonly marks = linkedSignal<ReadonlyArray<string>, Marks>({
        source: this.studentIds,
        computation: () => new Map(),
    });
    /** Without any that turned out to be saved after all. */
    private readonly changes = computed(() => {
        const learned = this.learned.hasValue()
            ? this.learned.value()
            : undefined;
        return toChanges(this.marks())
            .map((change) => ({
                ...change,
                add: change.add.filter(
                    (id) => !learned?.get(change.studentId)?.has(id)
                ),
            }))
            .filter(({ add }) => add.length);
    });
    readonly hasChanges = computed(() => this.changes().length > 0);

    /** Units nobody in the class has, counting what's ticked. */
    protected readonly unlearned = computed(() => {
        const learned = this.learned.hasValue()
            ? [...this.learned.value().values()]
            : [];
        return this.taught()
            .filter(
                ({ id }) =>
                    !this.marks().get(id)?.size &&
                    !learned.some((units) => units.has(id))
            )
            .map(({ name }) => name);
    });
    protected readonly canFinish = computed(
        () => !!this.classToFinish() && !this.isFinished()
    );

    protected readonly state = linkedSignal<ReadonlyArray<string>, SaveState>({
        source: this.studentIds,
        computation: () => 'idle',
    });
    readonly isSaving = computed(() => this.state() === 'saving');

    /** What the last save changed. Kept until it's undone, so Undo can be tried again. */
    private readonly lastSaved = linkedSignal<
        ReadonlyArray<string>,
        Array<CompletedUnitsChange>
    >({ source: this.studentIds, computation: () => [] });
    /** Whether the last save also finished the class. */
    private readonly didFinish = linkedSignal<ReadonlyArray<string>, boolean>({
        source: this.studentIds,
        computation: () => false,
    });
    private readonly toUndo = computed(() => toUndo(this.lastSaved()));
    protected readonly canUndo = computed(
        () => this.toUndo().length > 0 || this.didFinish()
    );

    protected readonly saveLabel = computed(() =>
        this.isSaving()
            ? 'Saving…'
            : this.hasChanges()
              ? `Save for ${count(this.changes().length, 'student')}`
              : 'Save'
    );
    protected readonly message = computed(() => {
        if (this.state() === 'undone') return 'Undone';
        if (this.state() !== 'saved') return '';
        const students = this.toUndo().length;
        return students ? `Saved for ${count(students, 'student')}` : 'Saved';
    });
    // A lost connection can fail after the server has saved, so neither says
    // that nothing changed. The lists are loaded again to show what did.
    protected readonly problem = computed(() => {
        if (this.state() === 'saveFailed')
            return "We couldn't confirm that saved. Check who has it above, then try again.";
        return this.state() === 'undoFailed'
            ? "We couldn't confirm that was undone. Check who has it above, then tap Undo again."
            : '';
    });

    protected canLearn(unitId: string): Array<string> {
        const learned = this.learned.hasValue()
            ? this.learned.value()
            : undefined;
        return this.studentIds().filter((id) => !learned?.get(id)?.has(unitId));
    }

    protected isEveryoneMarked(unitId: string): boolean {
        const marked = this.marks().get(unitId);
        return this.canLearn(unitId).every((id) => marked?.has(id));
    }

    protected markEveryone(unitId: string): void {
        this.mark(
            unitId,
            this.canLearn(unitId),
            !this.isEveryoneMarked(unitId)
        );
    }

    protected mark(
        unitId: string,
        studentIds: ReadonlyArray<string>,
        isMarked: boolean
    ): void {
        this.marks.update((marks) =>
            setMarked(marks, unitId, studentIds, isMarked)
        );
        this.state.set('idle');
        this.lastSaved.set([]);
        this.didFinish.set(false);
    }

    protected addUnit(unitId: string): void {
        if (unitId) this.added.update((added) => [...added, unitId]);
    }

    protected clear(): void {
        this.marks.set(new Map());
        this.state.set('idle');
    }

    protected async save(): Promise<void> {
        // With a unit still unmarked, staff may only be partway through.
        const isFinishing =
            this.canFinish() &&
            (!this.hasChanges() || this.unlearned().length === 0);
        const applied = await this.change(
            this.changes(),
            isFinishing || undefined
        );
        if (!applied) {
            this.state.set('saveFailed');
            return;
        }
        this.marks.set(new Map());
        this.lastSaved.set(applied);
        this.didFinish.set(isFinishing);
        this.state.set('saved');
    }

    protected async undo(): Promise<void> {
        const wasFinished = this.didFinish() ? false : undefined;
        if (!(await this.change(this.toUndo(), wasFinished))) {
            this.state.set('undoFailed');
            return;
        }
        this.lastSaved.set([]);
        this.didFinish.set(false);
        this.state.set('undone');
    }

    private async change(
        changes: Array<CompletedUnitsChange>,
        isMarked?: boolean
    ): Promise<Array<CompletedUnitsChange> | undefined> {
        const classToFinish = this.classToFinish();
        const request: ChangeCompletedUnitsRequest = {
            changes,
            ...(classToFinish &&
                isMarked !== undefined && {
                    markedClass: { ...classToFinish, isMarked },
                }),
        };
        this.state.set('saving');
        try {
            const { applied } = await firstValueFrom(
                requestOrThrow<ChangeCompletedUnitsResponse>(
                    this.functions,
                    'changeCompletedUnits',
                    request
                )
            );
            this.learned.update((learned) => {
                const next = new Map(learned);
                applied.forEach(({ studentId, add, remove }) => {
                    const units = new Set(next.get(studentId));
                    add.forEach((id) => units.add(id));
                    remove.forEach((id) => units.delete(id));
                    next.set(studentId, units);
                });
                return next;
            });
            if (request.markedClass)
                this.finishedChange.emit(request.markedClass.isMarked);
            return applied;
        } catch {
            this.learned.reload();
            return undefined;
        }
    }
}
