import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DOCUMENT,
    inject,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import type { FamilySection } from '@sol/student/domain';
import { EnrollSteps } from '../enroll-steps';
import { describeSection } from './answers';
import { describeChild } from './child-screens';
import { DetailsLoadingComponent } from './details-loading.component';
import { describeEveryAnswer, GivenAnswer } from './every-answer';
import { DetailsEntry, FamilyStore, isOnlyReview } from './family.store';

/** What's done and what's left. Every screen comes back here at the end. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-details-list',
    imports: [
        DetailsLoadingComponent,
        MatButton,
        MatIcon,
        NgTemplateOutlet,
        RouterLink,
    ],
    template: `
        @if (!store.loaded.hasValue()) {
            <sol-details-loading />
        } @else {
            <div class="page">
                <h1>Your details</h1>
                @if (store.isReviewDue()) {
                    <p class="intro">
                        It's been about two years, and staff rely on these in an
                        emergency. Please check each part. We save as you go.
                    </p>
                } @else {
                    <p class="intro">
                        We save as you go, so you can stop and come back on any
                        device.
                    </p>
                }
                @if (names(); as names) {
                    <p>
                        For <b>{{ names }}</b
                        >.
                        <a class="else" routerLink="/enroll/who"
                            >Someone else?</a
                        >
                    </p>
                }
                @if (couldNotSave()) {
                    <p class="problems" role="alert">
                        We couldn't save that. Check your connection and try
                        again.
                    </p>
                }
                <h2>Your family</h2>
                <ng-container
                    *ngTemplateOutlet="
                        list;
                        context: { $implicit: store.familyEntries() }
                    "
                />
                @for (group of store.childEntries(); track group.child.id) {
                    <h2>{{ group.child.firstName }}</h2>
                    <ng-container
                        *ngTemplateOutlet="
                            list;
                            context: { $implicit: group.entries }
                        "
                    />
                }
                @if (store.going().length > 0) {
                    <div class="who">
                        <a mat-stroked-button routerLink="/enroll/who/add"
                            >Add another child</a
                        >
                        <a mat-button routerLink="/enroll/who"
                            >Change who's going</a
                        >
                    </div>
                }
                @if (!store.nextEntry() && store.going().length > 0) {
                    <p class="notice">
                        <b>That's everything we need to know.</b>
                        @if (!steps.isSigned()) {
                            Next, read and sign two permissions.
                        }
                    </p>
                }
            </div>
            <div class="bar">
                @if (nextToReview(); as next) {
                    <button mat-flat-button type="button" (click)="goTo(next)">
                        {{ leftToReview() }} left to check
                    </button>
                } @else if (store.nextEntry(); as next) {
                    <a mat-flat-button [routerLink]="next.link"
                        >Next: {{ next.screen.title }}</a
                    >
                } @else if (store.going().length === 0) {
                    <a mat-flat-button routerLink="/enroll/who"
                        >Next: choose who's going</a
                    >
                } @else {
                    @if (steps.isSigned()) {
                        <a mat-flat-button routerLink="/enroll/pay"
                            >Next: review and pay</a
                        >
                    } @else {
                        <a mat-flat-button routerLink="/enroll/permissions"
                            >Next: permissions</a
                        >
                    }
                }
            </div>
        }

        <ng-template #list let-entries>
            <ul>
                @for (entry of asEntries(entries); track entry.screen.key) {
                    <li class="card" [class.review]="isOnlyReview(entry)">
                        <div>
                            <h3
                                [id]="headingId(entry)"
                                [attr.tabindex]="
                                    isOnlyReview(entry) ? -1 : null
                                "
                            >
                                {{ entry.screen.title }}
                            </h3>
                            @if (isOnlyReview(entry)) {
                                <ng-container
                                    *ngTemplateOutlet="
                                        everything;
                                        context: {
                                            $implicit: everyAnswer(entry),
                                        }
                                    "
                                />
                                @for (
                                    different of differences(entry);
                                    track different.name
                                ) {
                                    <h4>
                                        {{ different.name }}'s are different
                                    </h4>
                                    <ng-container
                                        *ngTemplateOutlet="
                                            everything;
                                            context: {
                                                $implicit: different.answers,
                                            }
                                        "
                                    />
                                }
                            } @else if (entry.isDone) {
                                @for (line of summary(entry); track $index) {
                                    <p>{{ line }}</p>
                                }
                            }
                        </div>
                        @if (isOnlyReview(entry)) {
                            <div class="answer">
                                <button
                                    mat-stroked-button
                                    type="button"
                                    [attr.aria-describedby]="headingId(entry)"
                                    [disabled]="
                                        confirming() === entry.screen.key
                                    "
                                    (click)="confirm(entry)"
                                >
                                    Still correct
                                </button>
                                <a
                                    mat-stroked-button
                                    [routerLink]="entry.link"
                                    [attr.aria-label]="
                                        'Change: ' + entry.screen.title
                                    "
                                    >Change</a
                                >
                            </div>
                        } @else {
                            @if (entry.hasUnfinished) {
                                <span class="started">Not saved yet</span>
                            } @else if (entry.isDone) {
                                <span class="done">
                                    <mat-icon aria-hidden="true"
                                        >check</mat-icon
                                    >
                                    Done
                                </span>
                            }
                            <a
                                mat-button
                                [routerLink]="entry.link"
                                [attr.aria-label]="
                                    action(entry) + ': ' + entry.screen.title
                                "
                            >
                                {{ action(entry) }}
                            </a>
                        }
                    </li>
                }
            </ul>
        </ng-template>
        <ng-template #everything let-answers>
            <dl>
                @for (given of asAnswers(answers); track $index) {
                    <div>
                        <dt>{{ given.question }}</dt>
                        <dd>{{ given.answer }}</dd>
                    </div>
                }
            </dl>
        </ng-template>
    `,
    styleUrl: './details.css',
    styles: `
        h2 {
            margin-top: 8px;
        }
        h3 {
            margin: 0;
            font: 600 20px/1.2 var(--sol-font-heading);
        }
        ul {
            display: flex;
            flex-direction: column;
            gap: 12px;
            margin: 0;
            padding: 0;
            list-style: none;
        }
        li {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            align-items: center;
            gap: 4px 12px;
        }
        li a {
            justify-self: start;
            margin-left: -12px;
        }
        .else {
            display: inline-flex;
            align-items: center;
            min-height: 44px;
            margin: -11px 0;
            color: var(--sol-primary);
            font-weight: 700;
        }
        .who {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px 12px;
        }
        .review {
            grid-template-columns: minmax(0, 1fr);
            gap: 14px;
            border: 2px solid var(--enroll-sun);
        }
        h3:focus {
            outline: none;
        }
        h4 {
            margin: 16px 0 0;
            font: 700 17px var(--sol-font-body);
        }
        dl {
            display: flex;
            flex-direction: column;
            gap: 8px;
            margin: 10px 0 0;
        }
        dt {
            color: var(--enroll-muted);
            font-size: 15px;
        }
        dd {
            margin: 0;
            font-weight: 700;
            overflow-wrap: anywhere;
            white-space: pre-line;
        }
        .answer {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
        }
        .answer > * {
            flex: 1 1 130px;
            margin: 0 !important;
        }
        li:not(.review) div:only-of-type:not(:has(p)) + a {
            margin: 0 -8px 0 0;
        }
        .done,
        .started {
            display: flex;
            align-items: center;
            align-self: start;
            gap: 4px;
            color: var(--sol-primary);
            font-weight: 700;
        }
        .started {
            color: var(--enroll-ink);
        }
    `,
})
export class DetailsListComponent {
    protected readonly store = inject(FamilyStore);
    protected readonly steps = inject(EnrollSteps);
    private readonly document = inject(DOCUMENT);

    constructor() {
        // Arriving from the end of a long screen would keep its scroll position.
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    protected readonly names = computed(() =>
        new Intl.ListFormat('en-US').format(
            this.store.going().map(({ firstName }) => firstName)
        )
    );
    protected readonly isOnlyReview = isOnlyReview;
    protected readonly couldNotSave = signal(false);
    protected readonly confirming = signal<string | undefined>(undefined);

    private readonly toReview = computed(() =>
        this.store.entries().filter(isOnlyReview)
    );
    protected readonly leftToReview = computed(() => this.toReview().length);
    /** Once nothing has to be filled in, what's left is all in this list. */
    protected readonly nextToReview = computed(() =>
        this.store
            .entries()
            .some((entry) => !entry.isDone || entry.hasUnfinished)
            ? undefined
            : this.toReview()[0]
    );

    protected headingId({ screen }: DetailsEntry): string {
        return `details-${screen.key}`;
    }

    protected everyAnswer({ screen, child }: DetailsEntry): Array<GivenAnswer> {
        return describeEveryAnswer(
            screen,
            child?.details ?? this.store.family()
        );
    }

    /** Children going who have their own version, such as another pickup person. */
    protected differences({
        screen,
        child,
    }: DetailsEntry): Array<{ name: string; answers: Array<GivenAnswer> }> {
        return child
            ? []
            : this.store
                  .going()
                  .filter(({ different }) =>
                      screen.sections.some((section) => section in different)
                  )
                  .map(({ firstName, different }) => ({
                      name: firstName,
                      answers: describeEveryAnswer(screen, {
                          ...this.store.family(),
                          ...different,
                      }),
                  }));
    }

    protected goTo(entry: DetailsEntry): void {
        const heading = this.document.getElementById(this.headingId(entry));
        heading?.closest('li')?.scrollIntoView({ block: 'start' });
        heading?.focus({ preventScroll: true });
    }

    protected async confirm(entry: DetailsEntry): Promise<void> {
        this.couldNotSave.set(false);
        this.confirming.set(entry.screen.key);
        try {
            await this.store.confirm(entry);
            // The button they tapped is gone, so take them to what's next.
            const next = this.toReview()[0];
            if (next) setTimeout(() => this.goTo(next));
        } catch {
            this.couldNotSave.set(true);
        } finally {
            this.confirming.set(undefined);
        }
    }

    protected asAnswers(answers: Array<GivenAnswer>): Array<GivenAnswer> {
        return answers;
    }

    /** Templates passed around lose their types. */
    protected asEntries(entries: Array<DetailsEntry>): Array<DetailsEntry> {
        return entries;
    }

    protected action({ isDone, hasUnfinished }: DetailsEntry): string {
        return hasUnfinished ? 'Finish' : isDone ? 'Change' : 'Start';
    }

    protected summary({ screen, child }: DetailsEntry): Array<string> {
        return child
            ? describeChild(screen.id, child.details)
            : screen.sections.flatMap((section) =>
                  describeSection(section as FamilySection, this.store.family())
              );
    }
}
