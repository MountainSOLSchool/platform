import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import {
    ClassDialogsService,
    RosterStudentComponent,
} from '@sol/admin/class-printouts';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { ClassRosterResponse } from '@sol/ts/firebase/api-types';
import { firstValueFrom } from 'rxjs';
import { describeChildren } from './dashboard-view';
import { classTimes, type StaffClass } from './staff-class';

/**
 * One class on one day. Today's say at a glance what to know about the
 * children; a brief one is a line that opens.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-class-meeting',
    imports: [MatButton, MatIcon, RosterStudentComponent],
    template: `
        @let c = meeting();
        @if (isBrief()) {
            <button
                type="button"
                class="brief"
                [attr.aria-expanded]="isOpen()"
                (click)="isOpen.set(!isOpen())"
            >
                <span>
                    <b>{{ c.name }}</b>
                    <span class="about">
                        {{ times().start }} ·
                        {{ describeChildren(c.enrolledCount) }}
                    </span>
                </span>
                <mat-icon aria-hidden="true">{{
                    isOpen() ? 'expand_less' : 'expand_more'
                }}</mat-icon>
            </button>
        }
        @if (!isBrief() || isOpen()) {
            <div class="meeting">
                @if (!isBrief()) {
                    <p class="time">
                        <b>{{ times().start }}</b>
                        @if (times().end) {
                            <span class="about">to {{ times().end }}</span>
                        }
                    </p>
                    <div class="what">
                        <h3>{{ c.name }}</h3>
                        <p class="about">{{ where() }}</p>
                        <p class="tags">
                            <span class="tag">{{
                                describeChildren(c.enrolledCount)
                            }}</span>
                            @if (allergyCount(); as count) {
                                <span class="tag danger">
                                    {{ count }} life-threatening
                                    {{ count === 1 ? 'allergy' : 'allergies' }}
                                </span>
                            }
                            @for (extra of extras(); track extra.name) {
                                <span class="tag"
                                    >{{ extra.name }}: {{ extra.count }}</span
                                >
                            }
                        </p>
                    </div>
                }
                <div class="actions">
                    @if (!isBrief()) {
                        <button
                            mat-flat-button
                            type="button"
                            [attr.aria-expanded]="isOpen()"
                            [attr.aria-label]="'Roster for ' + c.name"
                            (click)="isOpen.set(!isOpen())"
                        >
                            Roster
                        </button>
                    }
                    <button
                        mat-stroked-button
                        type="button"
                        [attr.aria-label]="'Forms for ' + c.name"
                        (click)="dialogs.openForms(address())"
                    >
                        Forms
                    </button>
                    <button
                        mat-stroked-button
                        type="button"
                        [disabled]="isLoadingEmails()"
                        [attr.aria-label]="'Emails for ' + c.name"
                        (click)="openEmails()"
                    >
                        Emails
                    </button>
                </div>
            </div>
            @if (haveEmailsFailed()) {
                <p class="problem" role="alert">
                    We couldn't load the emails. Try again.
                </p>
            }
            @if (roster.error()) {
                <p class="problem" role="alert">
                    We couldn't load the roster, so check for allergies before
                    class.
                    <button
                        mat-stroked-button
                        type="button"
                        (click)="roster.reload()"
                    >
                        Try again
                    </button>
                </p>
            } @else if (!students()) {
                <p class="about loading" role="status">
                    {{ isOpen() ? 'Loading…' : 'Checking for allergies…' }}
                </p>
            } @else if (isOpen()) {
                <div class="roster">
                    @for (student of students(); track student.id) {
                        <sol-roster-student [student]="student" />
                    } @empty {
                        <p>Nobody is enrolled yet.</p>
                    }
                </div>
            }
        }
    `,
    styles: `
        :host {
            display: block;
            --mat-button-filled-container-height: 44px;
            --mat-button-outlined-container-height: 44px;
        }
        h3,
        p {
            margin: 0;
        }
        h3 {
            font: 700 17px/1.3 var(--sol-font-body) !important;
        }
        .meeting {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 10px 14px;
            padding: 14px 18px;
        }
        .time {
            width: 76px;
        }
        .what {
            flex: 1 1 200px;
            min-width: 0;
        }
        .about {
            display: block;
            color: #4b5a45;
            font-size: 14px;
        }
        .tags,
        .actions {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
        }
        .tags {
            margin-top: 6px;
        }
        .tag {
            padding: 3px 10px;
            border-radius: 12px;
            background: #eef2ec;
            color: #4b5a45;
            font-size: 13px;
            font-weight: 700;
        }
        .danger {
            background: #fee2e2;
            color: #991b1b;
        }
        .brief {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            width: 100%;
            min-height: 56px;
            padding: 8px 18px;
            border: 0;
            background: none;
            color: inherit;
            font: inherit;
            text-align: left;
            cursor: pointer;
        }
        .brief:hover {
            background: #f3f7f1;
        }
        .brief:focus-visible {
            outline: 3px solid #f6c445;
            outline-offset: -3px;
        }
        .loading,
        .problem {
            padding: 0 18px 14px;
        }
        .problem {
            color: var(--sol-error);
        }
        .roster {
            display: flex;
            flex-direction: column;
            gap: 10px;
            padding: 0 12px 14px;
        }
    `,
})
export class ClassMeetingComponent {
    readonly meeting = input.required<StaffClass>();
    readonly isBrief = input(false, { transform: booleanAttribute });

    readonly #functions = inject(FirebaseFunctionsService);
    protected readonly dialogs = inject(ClassDialogsService);

    protected readonly isOpen = signal(false);
    protected readonly isLoadingEmails = signal(false);
    protected readonly haveEmailsFailed = signal(false);

    protected readonly times = computed(() =>
        classTimes(this.meeting().dailyTimes)
    );
    protected readonly where = computed(() => {
        const { location, instructors } = this.meeting();
        const teachers = instructors.map(({ firstName }) => firstName);
        return [
            location,
            new Intl.ListFormat('en-US').format(teachers.filter(Boolean)),
        ]
            .filter(Boolean)
            .join(' · ');
    });
    protected readonly address = computed(
        () => ({
            classId: this.meeting().id,
            semesterId: this.meeting().semesterId,
        }),
        // Fresh class counts shouldn't load the roster again.
        {
            equal: (a, b) =>
                a.classId === b.classId && a.semesterId === b.semesterId,
        }
    );

    protected readonly roster = rxResource({
        params: () =>
            !this.isBrief() || this.isOpen() ? this.address() : undefined,
        stream: ({ params: { classId, semesterId } }) =>
            requestOrThrow<ClassRosterResponse>(
                this.#functions,
                `classRoster?classId=${classId}&semesterId=${semesterId}`
            ),
    });
    protected readonly students = computed(() =>
        this.roster.hasValue() ? this.roster.value().students : undefined
    );
    protected readonly allergyCount = computed(
        () =>
            this.students()?.filter((s) => s.hasLifeThreateningAllergies).length
    );
    protected readonly extras = computed(() => {
        const names = (this.students() ?? []).flatMap(
            ({ additionalOptions }) => additionalOptions
        );
        return [...new Set(names)].map((name) => ({
            name,
            count: names.filter((other) => other === name).length,
        }));
    });

    protected readonly describeChildren = describeChildren;

    protected async openEmails() {
        this.isLoadingEmails.set(true);
        this.haveEmailsFailed.set(false);
        try {
            await firstValueFrom(
                this.dialogs.openEmails(this.address(), this.meeting().name)
            );
        } catch {
            this.haveEmailsFailed.set(true);
        } finally {
            this.isLoadingEmails.set(false);
        }
    }
}
