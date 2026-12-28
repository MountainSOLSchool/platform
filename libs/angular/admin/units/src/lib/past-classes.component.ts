import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { schoolDay } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    AllCompletedUnitsResponse,
    FullUnitsAndPathsResponse,
    SetClassUnitsRequest,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, forkJoin, map, of, switchMap } from 'rxjs';
import { ChooseUnitsComponent } from './choose-units.component';
import { newestFirst } from './newest-first';
import { type PastClass, type ToDo, toDos } from './past-classes';
import { choosableUnits } from './suggest-units';

/** Classes from before staff were reminded, for catching up on their units. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-past-classes',
    imports: [ChooseUnitsComponent, MatButton, MatProgressSpinner, RouterLink],
    template: `
        <a class="back" routerLink="/admin/units">Student units</a>
        <h1>Past classes</h1>
        <p>
            Classes that ended without their units chosen, or without everyone
            marked. The newest are first, and each one leaves the list once it's
            done.
        </p>
        <p role="status">{{ message() }}</p>
        @if (problem()) {
            <p class="problem" role="alert">{{ problem() }}</p>
        }
        @if (page.error()) {
            <div role="alert">
                <p>We couldn't load the past classes.</p>
                <button mat-button type="button" (click)="page.reload()">
                    Try again
                </button>
            </div>
        } @else if (page.hasValue()) {
            @for (semester of semesters(); track semester.id) {
                <section [attr.aria-labelledby]="'past-' + semester.id">
                    <h2 [id]="'past-' + semester.id">
                        {{ semester.name }} · {{ semester.toDos.length }} left
                    </h2>
                    <ul>
                        @for (c of semester.toDos; track c.id) {
                            <li>
                                <div class="class">
                                    <div>
                                        <span class="label">{{
                                            c.suggestions
                                                ? 'No units yet'
                                                : 'Not everyone is marked'
                                        }}</span>
                                        <strong>{{ c.name }}</strong>
                                        <span class="soft">{{
                                            describe(c)
                                        }}</span>
                                    </div>
                                    @if (c.suggestions) {
                                        <button
                                            mat-stroked-button
                                            type="button"
                                            [attr.aria-label]="
                                                'Choose units for ' + c.name
                                            "
                                            [attr.aria-expanded]="
                                                openId() === c.id
                                            "
                                            [disabled]="isSaving()"
                                            (click)="toggle(c.id)"
                                        >
                                            Choose units
                                        </button>
                                    } @else {
                                        <a
                                            mat-stroked-button
                                            [attr.aria-label]="
                                                'Mark units for ' + c.name
                                            "
                                            routerLink="/admin/units"
                                            [queryParams]="{
                                                semesterId: c.semesterId,
                                                classId: c.id,
                                            }"
                                            >Mark units</a
                                        >
                                    }
                                </div>
                                @if (c.suggestions && openId() === c.id) {
                                    <sol-choose-units
                                        [className]="c.name"
                                        [suggestions]="c.suggestions"
                                        [units]="units()"
                                        [isSaving]="isSaving()"
                                        (saved)="save(c, $event)"
                                    />
                                }
                            </li>
                        }
                    </ul>
                </section>
            } @empty {
                <p>
                    {{
                        olderCount()
                            ? 'Everything since summer 2025 is done.'
                            : 'Every past class is done.'
                    }}
                </p>
            }
            @if (olderCount() && !isOlderShown()) {
                <button
                    mat-button
                    type="button"
                    (click)="isOlderShown.set(true)"
                >
                    Show {{ olderCount() }} from before summer 2025
                </button>
            }
        } @else {
            <mat-spinner diameter="40" aria-label="Loading past classes" />
        }
    `,
    styles: `
        :host {
            display: block;
            max-width: 800px;
            margin: 0 auto;
            padding: 1rem;
        }
        .back {
            color: var(--sol-primary);
        }
        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }
        li {
            padding: 0.75rem 0;
            border-bottom: 1px solid var(--sol-disabled-bg, #e5e7eb);
        }
        .class {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
        }
        .class > div > * {
            display: block;
        }
        .class > :last-child {
            flex: none;
        }
        .class .label {
            width: fit-content;
            margin-bottom: 4px;
            padding: 3px 10px;
            border-radius: 12px;
            background: var(--sol-warning-light);
            color: #8a3200;
            font-size: 13px;
            font-weight: 700;
        }
        .soft {
            color: var(--sol-on-surface-variant);
        }
        .problem {
            color: var(--sol-error);
        }
        sol-choose-units {
            margin-top: 0.75rem;
        }
    `,
})
export class PastClassesComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly router = inject(Router);

    protected readonly page = rxResource({
        stream: () =>
            forkJoin({
                curriculum:
                    this.request<FullUnitsAndPathsResponse>(
                        'fullUnitsAndPaths'
                    ),
                learned: this.request<AllCompletedUnitsResponse>(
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
                semesters: this.request<{
                    semesters: Array<{
                        id: string;
                        name: string;
                        archived: boolean;
                    }>;
                }>('historicalSemesters').pipe(
                    map(({ semesters }) =>
                        semesters
                            .filter(({ archived }) => !archived)
                            .sort((a, b) => newestFirst(a.id, b.id))
                    )
                ),
            }).pipe(
                switchMap((page) =>
                    (page.semesters.length
                        ? forkJoin(
                              page.semesters.map(({ id }) =>
                                  this.getClasses(id)
                              )
                          )
                        : of([])
                    ).pipe(map((found) => ({ ...page, classes: found.flat() })))
                )
            ),
    });

    protected readonly isOlderShown = signal(false);
    protected readonly openId = signal<string | undefined>(undefined);
    protected readonly isSaving = signal(false);
    protected readonly message = signal('');
    protected readonly problem = signal('');

    private readonly toDos = computed(() => {
        if (!this.page.hasValue()) return [];
        const { classes, learned, curriculum } = this.page.value();
        return toDos(classes, learned, curriculum, schoolDay(Date.now()));
    });
    protected readonly olderCount = computed(
        () => this.toDos().filter(({ isOlder }) => isOlder).length
    );
    protected readonly semesters = computed(() => {
        if (!this.page.hasValue()) return [];
        const shown = this.toDos().filter(
            ({ isOlder }) => !isOlder || this.isOlderShown()
        );
        return this.page
            .value()
            .semesters.map((semester) => ({
                ...semester,
                toDos: shown.filter(
                    ({ semesterId }) => semesterId === semester.id
                ),
            }))
            .filter(({ toDos }) => toDos.length);
    });
    protected readonly units = computed(() =>
        this.page.hasValue() ? choosableUnits(this.page.value().curriculum) : []
    );

    protected describe({ students, marked, units, suggestions }: ToDo): string {
        const children = `${students} ${students === 1 ? 'child' : 'children'}`;
        return suggestions
            ? children
            : `${marked} of ${children} marked · ${units.join(', ')}`;
    }

    protected toggle(classId: string): void {
        this.openId.update((open) => (open === classId ? undefined : classId));
        this.message.set('');
        this.problem.set('');
    }

    protected async save(
        { id, name, semesterId }: ToDo,
        unitIds: Array<string>
    ): Promise<void> {
        const request: SetClassUnitsRequest = {
            semesterId,
            classId: id,
            unitIds,
        };
        this.isSaving.set(true);
        this.problem.set('');
        try {
            await firstValueFrom(this.request('setClassUnits', request));
        } catch {
            this.problem.set(
                `We couldn't confirm that saved. If ${name} is still listed, please try again.`
            );
            // It may have saved, or someone else may have chosen its units.
            this.page.reload();
            return;
        } finally {
            this.isSaving.set(false);
        }
        if (unitIds.length) {
            await this.router.navigate(['/admin/units'], {
                queryParams: { semesterId, classId: id },
            });
            return;
        }
        this.openId.set(undefined);
        this.message.set(
            `Saved. ${name} taught no units. To change that, edit the class.`
        );
        this.page.update(
            (page) =>
                page && {
                    ...page,
                    classes: page.classes.map((c) =>
                        c.id === id ? { ...c, teachesNoUnits: true } : c
                    ),
                }
        );
    }

    private getClasses(semesterId: string) {
        return this.request<{ classes: Array<Omit<PastClass, 'semesterId'>> }>(
            'getClassesForAdmin',
            { semesterId }
        ).pipe(
            map(({ classes }) =>
                classes.map((c): PastClass => ({ ...c, semesterId }))
            )
        );
    }

    private request<T>(name: string, body?: unknown) {
        return requestOrThrow<T>(this.functions, name, body);
    }
}
