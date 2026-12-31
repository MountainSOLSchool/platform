import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    LONGEST_CLASS_NAME,
    type MakeDraftClassesRequest,
} from '@sol/ts/firebase/api-types';
import { forkJoin, map } from 'rxjs';
import { type ExistingClass, alreadyThere } from './semester-draft';

export interface ClassToMake {
    id: string;
    name: string;
    unitIds: ReadonlyArray<string>;
    /** Its units, day, teacher and grades, in words. */
    details: string;
}

/** Shows which real classes a draft would make, and asks before making them. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-make-classes',
    imports: [MatButton, MatCheckbox, MatProgressSpinner],
    templateUrl: './make-classes.component.html',
    styleUrl: './make-classes.component.css',
})
export class MakeClassesComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    readonly semesterId = input.required<string>();
    /** Such as "spring 2027". */
    readonly semester = input.required<string>();
    readonly classes = input.required<ReadonlyArray<ClassToMake>>();
    /** Names of classes in the draft nobody has agreed to. */
    readonly notAgreed = input.required<string>();
    readonly isMaking = input.required<boolean>();
    readonly made = output<MakeDraftClassesRequest['classes']>();
    readonly closed = output<void>();

    protected readonly now = rxResource({
        params: () => this.semesterId(),
        stream: ({ params: semesterId }) =>
            forkJoin({
                existing: requestOrThrow<{ classes: Array<ExistingClass> }>(
                    this.functions,
                    'getClassesForAdmin',
                    { semesterId }
                ),
                all: requestOrThrow<{ semesters: Array<{ id: string }> }>(
                    this.functions,
                    'historicalSemesters'
                ),
            }).pipe(
                map(({ existing, all }) => ({
                    existing: existing.classes,
                    isNewSemester: !all.semesters.some(
                        ({ id }) => id === semesterId
                    ),
                }))
            ),
    });

    /** Ones staff checked or unchecked themselves. */
    private readonly chosen = signal<Readonly<Record<string, boolean>>>({});
    protected readonly rows = computed(() => {
        const existing = this.now.hasValue() ? this.now.value().existing : [];
        return this.classes().map((one) => {
            const similar = alreadyThere(one, existing);
            return {
                ...one,
                similar,
                isChecked: this.chosen()[one.id] ?? !similar,
            };
        });
    });
    protected readonly checked = computed(() =>
        this.rows().filter(({ isChecked }) => isChecked)
    );
    protected readonly makeText = computed(() => {
        const count = this.checked().length;
        if (!count) return 'Make classes';
        return `Make ${count} ${count === 1 ? 'class' : 'classes'}`;
    });

    protected choose(id: string, isChecked: boolean): void {
        this.chosen.update((chosen) => ({ ...chosen, [id]: isChecked }));
    }

    protected make(): void {
        this.made.emit(
            this.checked().map(({ id, name }) => ({
                id,
                name: name.slice(0, LONGEST_CLASS_NAME),
            }))
        );
    }
}
