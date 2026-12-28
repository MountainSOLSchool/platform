import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    model,
    output,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { requestOrThrow } from '@sol/angular/request';
import { OpenClassesLoader, pathTitle } from '@sol/angular/units';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    AllCompletedUnitsResponse,
    FullUnitsAndPathsResponse,
} from '@sol/ts/firebase/api-types';
import { defaultIfEmpty, forkJoin, map } from 'rxjs';
import { closeToFinishing, type ClassWithStudents } from './close-to-finishing';
import { count } from './mark-class';

export interface CloseFilter {
    within: number;
    /** All paths when empty. */
    pathId: string;
    isEveryone: boolean;
}

/** Who has only a few units left on a path, and which ones. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-close-to-finishing',
    imports: [
        MatButton,
        MatButtonToggle,
        MatButtonToggleGroup,
        MatCheckbox,
        MatFormField,
        MatLabel,
        MatOption,
        MatProgressSpinner,
        MatSelect,
    ],
    template: `
        <div class="filters">
            <span id="within">Units left, at most</span>
            <mat-button-toggle-group
                aria-labelledby="within"
                [value]="filter().within"
                (change)="change({ within: $event.value })"
            >
                @for (units of [1, 2, 3, 4]; track units) {
                    <mat-button-toggle [value]="units">{{
                        units
                    }}</mat-button-toggle>
                }
            </mat-button-toggle-group>
            <mat-form-field subscriptSizing="dynamic">
                <mat-label>Path</mat-label>
                <mat-select
                    [value]="filter().pathId"
                    (valueChange)="change({ pathId: $event })"
                >
                    <mat-option value="">All paths</mat-option>
                    @for (path of curriculum().paths; track path.id) {
                        <mat-option [value]="path.id">{{
                            pathTitle(path.name)
                        }}</mat-option>
                    }
                </mat-select>
            </mat-form-field>
            <mat-checkbox
                [checked]="filter().isEveryone"
                (change)="change({ isEveryone: $event.checked })"
                >Include students with no class in the past year</mat-checkbox
            >
        </div>

        @if (found.error()) {
            <div role="alert">
                <p>We couldn't load who is close to finishing.</p>
                <button mat-button type="button" (click)="found.reload()">
                    Try again
                </button>
            </div>
        } @else if (found.hasValue()) {
            <p role="status">{{ summary() }}</p>
            <p class="soft">
                This counts only units recorded here, so some students may be
                closer than it says.
            </p>
            @for (path of paths(); track path.id) {
                <section [attr.aria-labelledby]="'close-' + path.id">
                    <h2 [id]="'close-' + path.id">{{ path.title }}</h2>
                    <ul class="students">
                        @for (student of path.students; track student.id) {
                            <li>
                                <div class="who">
                                    <button
                                        mat-button
                                        type="button"
                                        (click)="picked.emit(student.id)"
                                    >
                                        {{ student.name }}
                                    </button>
                                    <span>{{
                                        count(student.left, 'unit') + ' left'
                                    }}</span>
                                </div>
                                <ul class="needs">
                                    @for (need of student.needs; track $index) {
                                        <li>
                                            {{ need.name }}
                                            @if (need.note) {
                                                <span class="open">{{
                                                    need.note
                                                }}</span>
                                            }
                                        </li>
                                    }
                                    @if (student.isRangerUnfinished) {
                                        <li class="soft">
                                            Ranger isn't finished yet
                                        </li>
                                    }
                                </ul>
                            </li>
                        }
                    </ul>
                </section>
            }
        } @else {
            <mat-spinner
                diameter="40"
                aria-label="Loading who is close to finishing"
            />
        }
    `,
    styles: `
        :host {
            display: block;
            max-width: 800px;
        }
        .filters {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 0.75rem 1rem;
        }
        mat-form-field {
            width: 180px;
        }
        h2 {
            margin-bottom: 0;
        }
        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }
        .students > li {
            display: flex;
            flex-wrap: wrap;
            gap: 0 1rem;
            padding: 0.5rem 0;
            border-bottom: 1px solid var(--sol-disabled-bg, #e5e7eb);
        }
        .who {
            flex: 0 0 240px;
        }
        .who span {
            display: block;
            padding-left: 12px;
        }
        .needs {
            flex: 1 1 280px;
            padding: 0.5rem 12px;
        }
        .needs li + li {
            margin-top: 0.5rem;
        }
        .open {
            display: block;
            color: var(--sol-primary);
            font-weight: 700;
        }
        .soft,
        .who span {
            color: var(--sol-on-surface-variant);
        }
    `,
})
export class CloseToFinishingComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly openClasses = inject(OpenClassesLoader).openClasses;

    readonly curriculum = input.required<FullUnitsAndPathsResponse>();
    readonly students =
        input.required<ReadonlyArray<{ id: string; name: string }>>();
    /** The semesters whose students come first. */
    readonly semesterIds = input.required<ReadonlyArray<string>>();
    /** Kept by the page, so it's the same after looking at a student. */
    readonly filter = model.required<CloseFilter>();
    readonly picked = output<string>();

    protected readonly found = rxResource({
        params: () => this.semesterIds(),
        stream: ({ params: semesterIds }) =>
            forkJoin({
                learned: requestOrThrow<AllCompletedUnitsResponse>(
                    this.functions,
                    'allCompletedUnits'
                ).pipe(
                    map(
                        ({ students }) =>
                            new Map(
                                students.map(({ studentId, unitIds }) => [
                                    studentId,
                                    new Set(unitIds),
                                ])
                            )
                    )
                ),
                openClasses: this.openClasses,
                classes: forkJoin([
                    ...semesterIds.map((semesterId) =>
                        requestOrThrow<{ classes: Array<ClassWithStudents> }>(
                            this.functions,
                            'classes',
                            { query: { semesterId } }
                        )
                    ),
                ]).pipe(
                    defaultIfEmpty([]),
                    map((semesters) =>
                        semesters.flatMap(({ classes }) => classes)
                    )
                ),
            }),
    });

    protected readonly paths = computed(() => {
        if (!this.found.hasValue()) return [];
        const { learned, openClasses, classes } = this.found.value();
        const recent = new Set(
            classes.flatMap(({ studentIds = [] }) => studentIds)
        );
        const { within, pathId, isEveryone } = this.filter();
        return closeToFinishing({
            curriculum: this.curriculum(),
            students: this.students().filter(
                ({ id }) => isEveryone || recent.has(id)
            ),
            learned,
            openClasses,
            currentClasses: classes.filter(({ endMs }) => endMs >= Date.now()),
            within,
        }).filter(({ id }) => !pathId || id === pathId);
    });

    protected readonly summary = computed(() => {
        const students = new Set(
            this.paths().flatMap(({ students }) => students.map(({ id }) => id))
        );
        const units = count(this.filter().within, 'unit');
        return students.size
            ? `${count(students.size, 'student')} with ${units} or fewer left.`
            : `Nobody has ${units} or fewer left.`;
    });

    protected readonly count = count;
    protected readonly pathTitle = pathTitle;

    protected change(change: Partial<CloseFilter>): void {
        this.filter.update((filter) => ({ ...filter, ...change }));
    }
}
