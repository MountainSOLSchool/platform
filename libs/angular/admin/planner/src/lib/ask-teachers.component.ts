import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { CurriculumLoader } from '@sol/angular/units';
import { plannedUnits, semesterAt } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    AskTeachersRequest,
    AskTeachersResponse,
    TeachingAnswer,
    UnitPlanResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, forkJoin, map, switchMap } from 'rxjs';
import {
    fullName,
    repliesTo,
    semesterName,
    type UnitToAsk,
    unitsToAsk,
} from './ask-teachers';
import { RecentStudentsLoader } from './recent-students-loader';
import { TeacherAnswerComponent } from './teacher-answer.component';
import { currentSemester } from './two-year-map';

const SEMESTERS_AHEAD = [1, 2, 3, 4];
const PAST_YEAR = [3, 2, 1, 0];
const FIRST_FEW = 8;

/** Staff see who needs each unit, choose what to ask teachers, and write down what they say. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-ask-teachers',
    imports: [
        MatButton,
        MatButtonToggle,
        MatButtonToggleGroup,
        MatCheckbox,
        MatProgressSpinner,
        MatSlideToggle,
        NgTemplateOutlet,
        RouterLink,
        TeacherAnswerComponent,
    ],
    templateUrl: './ask-teachers.component.html',
    styleUrl: './ask-teachers.component.css',
})
export class AskTeachersComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly curriculum = inject(CurriculumLoader).curriculum;
    private readonly recentStudents = inject(RecentStudentsLoader);

    protected readonly page = rxResource({
        stream: () =>
            this.request<{ activeSemesterId?: string }>(
                'historicalSemesters'
            ).pipe(
                map(({ activeSemesterId }) =>
                    currentSemester(activeSemesterId, new Date())
                ),
                switchMap((now) =>
                    forkJoin({
                        curriculum: this.curriculum,
                        plan: this.request<UnitPlanResponse>('unitPlan').pipe(
                            map(({ plan }) => plan)
                        ),
                        students: this.loadStudents(
                            PAST_YEAR.map((ago) => semesterAt(now - ago).id)
                        ),
                    }).pipe(
                        map((loaded) => ({
                            ...loaded,
                            semesters: SEMESTERS_AHEAD.map((ahead) =>
                                semesterAt(now + ahead)
                            ),
                        }))
                    )
                )
            ),
    });

    protected readonly semesters = computed(() =>
        this.page.hasValue() ? this.page.value().semesters : []
    );
    protected readonly semesterId = linkedSignal<string | undefined>(
        () => this.semesters()[0]?.id
    );
    protected readonly semester = computed(() =>
        semesterName(this.semesterId() ?? '')
    );

    protected readonly ask = rxResource({
        params: () => this.semesterId(),
        stream: ({ params: semesterId }) =>
            this.request<AskTeachersResponse>('askTeachers', { semesterId }),
    });
    private readonly asked = computed(() =>
        this.ask.hasValue() ? this.ask.value() : { units: [], teachers: [] }
    );
    /** Stays the same while answers are saved, so the checkboxes do too. */
    private readonly askedIds = computed<ReadonlyArray<string>>(
        () => this.asked().units,
        { equal: (a, b) => a.join() === b.join() }
    );
    protected readonly isAsked = computed(() => !!this.askedIds().length);

    private readonly choices = computed(() => {
        const semesterId = this.semesterId();
        if (!this.page.hasValue() || !semesterId) return undefined;
        const { curriculum, students, plan } = this.page.value();
        return unitsToAsk({
            curriculum,
            students,
            plannedIds: plannedUnits(plan, semesterId),
            askedIds: this.askedIds(),
        });
    });
    protected readonly planned = computed(() =>
        this.withReplies(this.choices()?.planned)
    );
    protected readonly others = computed(() =>
        this.withReplies(this.choices()?.others)
    );

    /** Off for a screen other people can see. */
    protected readonly showsNames = signal(true);

    protected readonly showsAll = linkedSignal({
        source: this.semesterId,
        computation: () => false,
    });
    /** Anything already asked about always shows. */
    protected readonly shownOthers = computed(() => {
        const asked = new Set(this.askedIds());
        return this.others().filter(
            ({ id }, i) => this.showsAll() || i < FIRST_FEW || asked.has(id)
        );
    });

    /** Starts as what staff chose before, or else what's planned. */
    protected readonly chosen = linkedSignal<ReadonlySet<string>>(
        () =>
            new Set(
                this.isAsked()
                    ? this.askedIds()
                    : this.choices()?.planned.map(({ id }) => id)
            )
    );
    protected readonly hasChanges = computed(() => {
        const asked = this.askedIds();
        const chosen = this.chosen();
        return (
            asked.length !== chosen.size || asked.some((id) => !chosen.has(id))
        );
    });
    protected readonly status = computed(() => {
        const count = this.chosen().size;
        if (!count) return 'Choose at least one unit.';
        const units = `${count} ${count === 1 ? 'unit' : 'units'}`;
        if (!this.isAsked()) return `${units} chosen.`;
        return this.hasChanges()
            ? `${units} chosen. Not saved yet.`
            : `Asking about ${units}.`;
    });
    protected readonly isSaving = signal(false);
    /** What failed to save: the list of units, or a teacher's answer by ID. */
    protected readonly failed = signal<string | undefined>(undefined);

    protected readonly teachers = computed(() =>
        this.asked().teachers.map((teacher) => ({
            ...teacher,
            name: fullName(teacher),
            days: teacher.answer?.days.length
                ? `Free ${teacher.answer.days.join(', ')}`
                : 'No days chosen',
        }))
    );
    /** The saved list, in the order it's shown. */
    protected readonly askedUnits = computed(() => {
        const asked = new Set(this.askedIds());
        const { planned = [], others = [] } = this.choices() ?? {};
        return [...planned, ...others].filter(({ id }) => asked.has(id));
    });
    /** Teachers whose answers are being written down. */
    protected readonly writing = linkedSignal<
        string | undefined,
        ReadonlySet<string>
    >({ source: this.semesterId, computation: () => new Set() });
    protected readonly answered = computed(
        () => this.teachers().filter(({ answer }) => answer).length
    );

    protected reload(): void {
        if (this.page.error()) this.page.reload();
        if (this.ask.error()) this.ask.reload();
    }

    protected pickSemester(semesterId: string): void {
        this.failed.set(undefined);
        this.semesterId.set(semesterId);
    }

    protected choose(unitId: string, isChosen: boolean): void {
        this.chosen.update((chosen) => toggled(chosen, unitId, isChosen));
    }

    protected async saveUnits(): Promise<void> {
        const { planned = [], others = [] } = this.choices() ?? {};
        await this.save({
            units: [...planned, ...others]
                .map(({ id }) => id)
                .filter((id) => this.chosen().has(id)),
        });
    }

    protected async saveAnswer(
        teacherId: string,
        answer: TeachingAnswer
    ): Promise<void> {
        if (await this.save({ said: { teacherId, answer } })) {
            this.write(teacherId, false);
        }
    }

    protected write(teacherId: string, isWriting: boolean): void {
        this.failed.set(undefined);
        this.writing.update((writing) =>
            toggled(writing, teacherId, isWriting)
        );
    }

    private async save(
        changes: Pick<AskTeachersRequest, 'units' | 'said'>
    ): Promise<boolean> {
        const semesterId = this.semesterId();
        if (!semesterId) return false;
        const request: AskTeachersRequest = { semesterId, ...changes };
        this.failed.set(undefined);
        this.isSaving.set(true);
        try {
            this.ask.set(
                await firstValueFrom(
                    this.request<AskTeachersResponse>('askTeachers', request)
                )
            );
            return true;
        } catch {
            this.failed.set(changes.said?.teacherId ?? 'units');
            return false;
        } finally {
            this.isSaving.set(false);
        }
    }

    private withReplies(units: ReadonlyArray<UnitToAsk> = []) {
        const { teachers } = this.asked();
        return units.map((unit) => {
            const more = unit.close.length ? 'more ' : '';
            const count = unit.others.length;
            return {
                ...unit,
                closeTitle:
                    unit.close.length === 1
                        ? '1 student is close to graduating'
                        : `${unit.close.length} students are close to graduating`,
                othersTitle:
                    count === 1
                        ? `1 ${more}student needs it`
                        : `${count} ${more}students need it`,
                replies: repliesTo(unit.id, teachers),
            };
        });
    }

    private loadStudents(semesterIds: Array<string>) {
        return forkJoin({
            recent: this.recentStudents.load(semesterIds),
            all: this.request<{
                students: Array<{
                    id: string;
                    first_name?: string;
                    last_name?: string;
                }>;
            }>('allStudents', { fields: ['id', 'first_name', 'last_name'] }),
        }).pipe(
            map(({ recent, all }) => {
                const names = new Map(
                    all.students.map(({ id, first_name, last_name }) => [
                        id,
                        fullName({
                            firstName: first_name,
                            lastName: last_name,
                        }),
                    ])
                );
                return recent.flatMap((student) => {
                    const name = names.get(student.id);
                    return name ? [{ ...student, name }] : [];
                });
            })
        );
    }

    private request<T>(name: string, body?: unknown) {
        return requestOrThrow<T>(this.functions, name, body);
    }
}

function toggled(
    ids: ReadonlySet<string>,
    id: string,
    isIn: boolean
): ReadonlySet<string> {
    const next = new Set(ids);
    if (isIn) next.add(id);
    else next.delete(id);
    return next;
}
