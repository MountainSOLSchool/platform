import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import {
    rxResource,
    takeUntilDestroyed,
    toSignal,
} from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { schoolDay } from '@sol/classes/domain';
import type { SemesterEnrollment } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    GetChecksResponse,
    GetSentInvitationsResponse,
    OutreachProgress,
} from '@sol/ts/firebase/api-types';
import { forkJoin, fromEvent, map, of, switchMap } from 'rxjs';
import { ClassFillsComponent } from './class-fills.component';
import { ClassMeetingComponent } from './class-meeting.component';
import { DashboardCardComponent } from './dashboard-card.component';
import {
    classConcerns,
    classesOn,
    daysAhead,
    describeToday,
    fillsOf,
    lateChecks,
    newestEnrollments,
    nextToStart,
    semestersToShow,
    type SemesterList,
} from './dashboard-view';
import { OutreachCardComponent } from './outreach-card.component';
import { outreachTasks } from './outreach-tasks';
import { unmarkedUnits } from './unmarked-units';
import {
    firstMeeting,
    formatDay,
    toStaffClass,
    type StaffClassAnswer,
} from './staff-class';

type Card = 'today' | 'attention' | 'reach' | 'ahead' | 'fills' | 'new';

/** What staff need today, then what needs doing, then how sign-ups are going. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-dashboard',
    imports: [
        ClassFillsComponent,
        ClassMeetingComponent,
        DashboardCardComponent,
        MatButton,
        NgTemplateOutlet,
        OutreachCardComponent,
        RouterLink,
    ],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
    readonly #functions = inject(FirebaseFunctionsService);
    readonly #document = inject(DOCUMENT);

    protected readonly today = signal(schoolDay(Date.now()));

    protected readonly classList = rxResource({
        stream: () =>
            requestOrThrow<SemesterList>(
                this.#functions,
                'historicalSemesters'
            ).pipe(
                switchMap((semesters) => {
                    const ids = semestersToShow(semesters, this.today());
                    return (
                        ids.length
                            ? forkJoin(ids.map((id) => this.#getClasses(id)))
                            : of([])
                    ).pipe(
                        map((classes) => ({
                            semesters,
                            classes: classes.flat(),
                        }))
                    );
                })
            ),
    });
    protected readonly checks = rxResource({
        stream: () =>
            requestOrThrow<GetChecksResponse>(
                this.#functions,
                'checks/getChecks'
            ),
    });
    protected readonly invitations = rxResource({
        stream: () =>
            requestOrThrow<GetSentInvitationsResponse>(
                this.#functions,
                'invitations/getSent'
            ).pipe(
                // Missing until the functions are released too.
                map((answer) => ({
                    ...answer,
                    progress: answer.progress ?? [],
                }))
            ),
    });
    protected readonly enrollments = rxResource({
        stream: () =>
            requestOrThrow<Array<SemesterEnrollment>>(
                this.#functions,
                'adminEnrollments'
            ),
    });

    readonly #classes = computed(() =>
        this.classList.hasValue() ? this.classList.value().classes : undefined
    );

    protected readonly todaysClasses = computed(() => {
        const classes = this.#classes();
        return classes && classesOn(classes, this.today());
    });
    protected readonly ahead = computed(() => {
        const classes = this.#classes();
        return classes && daysAhead(classes, this.today());
    });
    protected readonly next = computed(() =>
        nextToStart(this.#classes() ?? [], this.today())
    );
    protected readonly fills = computed(() => {
        const classes = this.#classes();
        return classes && fillsOf(classes, this.today());
    });
    protected readonly concerns = computed(() => [
        ...lateChecks(
            this.checks.hasValue() ? this.checks.value().checks : [],
            this.today()
        ),
        ...unmarkedUnits(this.#classes() ?? [], this.today()),
        // Without it, families only look as if nobody invited them yet.
        ...classConcerns(
            this.#classes() ?? [],
            this.today(),
            this.invitations.hasValue() ? this.invitations.value().sent : []
        ),
    ]);
    /** Undefined until it's known which ones staff have already done. */
    protected readonly outreach = computed(() =>
        this.classList.hasValue() && this.invitations.hasValue()
            ? outreachTasks(
                  {
                      ...this.classList.value(),
                      ...this.invitations.value(),
                  },
                  this.today()
              )
            : undefined
    );
    protected readonly isEverythingChecked = computed(
        () => this.classList.hasValue() && this.checks.hasValue()
    );
    protected readonly newest = computed(
        () =>
            this.enrollments.hasValue() &&
            newestEnrollments(this.enrollments.value(), this.today(), schoolDay)
    );

    protected readonly date = computed(() =>
        formatDay(this.today(), {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
        })
    );
    protected readonly summary = computed(() => {
        const classes = this.todaysClasses();
        return (
            classes &&
            describeToday(
                classes.length,
                this.concerns().filter(({ isHandled }) => !isHandled).length
            )
        );
    });

    readonly #isWide = toSignal(
        inject(BreakpointObserver)
            .observe('(min-width: 1100px)')
            .pipe(map(({ matches }) => matches)),
        { initialValue: false }
    );
    /** Between semesters nobody needs a roster, so sign-ups come first. */
    protected readonly columns = computed((): Array<Array<Card>> => {
        const isBetweenSemesters =
            this.todaysClasses()?.length === 0 && this.ahead()?.length === 0;
        if (this.#isWide()) {
            return isBetweenSemesters
                ? [
                      ['fills', 'today'],
                      ['attention', 'reach', 'new'],
                  ]
                : [
                      ['today', 'fills'],
                      ['attention', 'reach', 'ahead', 'new'],
                  ];
        }
        return isBetweenSemesters
            ? [['attention', 'reach', 'fills', 'today', 'new']]
            : [['today', 'attention', 'reach', 'ahead', 'fills', 'new']];
    });

    constructor() {
        // A tab left open overnight shouldn't show yesterday's classes.
        fromEvent(this.#document, 'visibilitychange')
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                const day = schoolDay(Date.now());
                if (this.#document.hidden || day === this.today()) return;
                this.today.set(day);
                this.classList.reload();
                this.checks.reload();
                this.invitations.reload();
                this.enrollments.reload();
            });
    }

    protected saveProgress(saved: OutreachProgress): void {
        this.invitations.update(
            (answer) =>
                answer && {
                    ...answer,
                    progress: [
                        ...answer.progress.filter(
                            ({ taskId }) => taskId !== saved.taskId
                        ),
                        saved,
                    ],
                }
        );
    }

    #getClasses(semesterId: string) {
        return requestOrThrow<{ classes: Array<StaffClassAnswer> }>(
            this.#functions,
            'getClassesForAdmin',
            { semesterId }
        ).pipe(
            map(({ classes }) =>
                classes.map((answer) => toStaffClass(answer, semesterId))
            )
        );
    }

    protected readonly firstMeeting = firstMeeting;
    protected readonly shortWeekday = (day: string) =>
        formatDay(day, { weekday: 'short' });
    protected readonly longDay = (day: string) =>
        formatDay(day, { weekday: 'long', month: 'long', day: 'numeric' });
}
