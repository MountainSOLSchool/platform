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
import { MatAnchor, MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { SolToastService } from '@sol/angular/toast';
import { CurriculumLoader } from '@sol/angular/units';
import { plannedUnits, semesterAt } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    AskTeachersRequest,
    AskTeachersResponse,
    UnitPlanResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, forkJoin, map, switchMap } from 'rxjs';
import {
    reasonToTeach,
    repliesTo,
    semesterName,
    teacherName,
    unitsToAsk,
} from './ask-teachers';
import { RecentStudentsLoader } from './recent-students-loader';
import { currentSemester } from './two-year-map';

const SEMESTERS_AHEAD = [1, 2, 3, 4];
const PAST_YEAR = [3, 2, 1, 0];
const FIRST_FEW = 8;

/** Staff choose what to ask teachers about, send the links and see the answers. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-ask-teachers',
    imports: [
        MatAnchor,
        MatButton,
        MatButtonToggle,
        MatButtonToggleGroup,
        MatCheckbox,
        MatProgressSpinner,
        NgTemplateOutlet,
        RouterLink,
    ],
    templateUrl: './ask-teachers.component.html',
    styleUrl: './ask-teachers.component.css',
})
export class AskTeachersComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly curriculum = inject(CurriculumLoader).curriculum;
    private readonly recentStudents = inject(RecentStudentsLoader);
    private readonly toast = inject(SolToastService);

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
                        students: this.recentStudents.load(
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
    protected readonly isAsked = computed(() => !!this.asked().units.length);

    private readonly choices = computed(() => {
        const semesterId = this.semesterId();
        if (!this.page.hasValue() || !semesterId) return undefined;
        const { curriculum, students, plan } = this.page.value();
        return unitsToAsk({
            curriculum,
            students,
            plannedIds: plannedUnits(plan, semesterId),
            askedIds: this.asked().units.map(({ unitId }) => unitId),
        });
    });
    protected readonly planned = computed(() =>
        this.withReplies(this.choices()?.planned)
    );
    protected readonly others = computed(() =>
        this.withReplies(this.choices()?.others)
    );

    protected readonly showsAll = linkedSignal({
        source: this.semesterId,
        computation: () => false,
    });
    /** Anything already asked about always shows. */
    protected readonly shownOthers = computed(() => {
        const asked = new Set(this.asked().units.map(({ unitId }) => unitId));
        return this.others().filter(
            ({ unitId }, i) =>
                this.showsAll() || i < FIRST_FEW || asked.has(unitId)
        );
    });

    /** Starts as what teachers were asked, or else what's planned. */
    protected readonly chosen = linkedSignal<ReadonlySet<string>>(
        () =>
            new Set(
                (this.isAsked()
                    ? this.asked().units
                    : (this.choices()?.planned ?? [])
                ).map(({ unitId }) => unitId)
            )
    );
    protected readonly hasChanges = computed(() => {
        const { units } = this.asked();
        const chosen = this.chosen();
        return (
            units.length !== chosen.size ||
            units.some(({ unitId }) => !chosen.has(unitId))
        );
    });
    protected readonly status = computed(() => {
        const count = this.chosen().size;
        if (!count) return 'Choose at least one unit.';
        const units = `${count} ${count === 1 ? 'unit' : 'units'}`;
        if (!this.isAsked()) return `${units} chosen.`;
        return this.hasChanges()
            ? `${units} chosen. Teachers see this once you save.`
            : `Teachers see ${units}.`;
    });
    protected readonly isSaving = signal(false);
    protected readonly problem = signal('');

    protected readonly teachers = computed(() =>
        this.asked().teachers.map((teacher) => {
            const { answer } = teacher;
            return {
                ...teacher,
                name: teacherName(teacher),
                days: answer?.days.length
                    ? `Free ${answer.days.join(', ')}`
                    : 'No days chosen',
            };
        })
    );
    protected readonly answered = computed(
        () => this.teachers().filter(({ answer }) => answer).length
    );

    protected reload(): void {
        if (this.page.error()) this.page.reload();
        if (this.ask.error()) this.ask.reload();
    }

    protected pickSemester(semesterId: string): void {
        this.problem.set('');
        this.semesterId.set(semesterId);
    }

    protected choose(unitId: string, isChosen: boolean): void {
        this.chosen.update((chosen) => {
            const next = new Set(chosen);
            if (isChosen) next.add(unitId);
            else next.delete(unitId);
            return next;
        });
    }

    protected async save(): Promise<void> {
        const semesterId = this.semesterId();
        const choices = this.choices();
        if (!semesterId || !choices) return;
        const request: AskTeachersRequest = {
            semesterId,
            units: [...choices.planned, ...choices.others]
                .filter(({ unitId }) => this.chosen().has(unitId))
                .map(({ unitId, helps, close }) => ({ unitId, helps, close })),
        };
        this.problem.set('');
        this.isSaving.set(true);
        try {
            const asked = await firstValueFrom(
                this.request<AskTeachersResponse>('askTeachers', request)
            );
            this.ask.set(asked);
        } catch {
            this.problem.set("That didn't save. Try again.");
        }
        this.isSaving.set(false);
    }

    protected linkTo(linkId: string): string {
        return `${location.origin}/teach/${linkId}`;
    }

    protected async copyMessage(
        firstName: string,
        linkId: string
    ): Promise<void> {
        const message = `Hi ${firstName}! What could you teach in ${this.semester()}? These units would help our students most. You can answer here without signing in: ${this.linkTo(linkId)}`;
        try {
            await navigator.clipboard.writeText(message);
            this.toast.add({
                severity: 'success',
                detail: `Copied a message for ${firstName}. Paste it into an email or text`,
            });
        } catch {
            this.toast.add({
                severity: 'error',
                detail: "That didn't copy. Open the page and copy its address",
            });
        }
    }

    private withReplies(units: ReturnType<typeof unitsToAsk>['planned'] = []) {
        const { teachers } = this.asked();
        return units.map((unit) => ({
            ...unit,
            reason: reasonToTeach(unit),
            replies: repliesTo(unit.unitId, teachers),
        }));
    }

    private request<T>(name: string, body?: unknown) {
        return requestOrThrow<T>(this.functions, name, body);
    }
}
