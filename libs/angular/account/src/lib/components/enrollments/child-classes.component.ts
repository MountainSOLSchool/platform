import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { describeDates, describeDays } from '@sol/classes/domain';
import type { EnrolledChild, EnrolledClass } from '@sol/ts/firebase/api-types';

const DAY_MS = 86_400_000;
/** Older records can be missing an end date. */
const isOver = ({ startMs, endMs }: EnrolledClass) =>
    (endMs || startMs) + DAY_MS < Date.now();

/** What one child is in, soonest first, and a way to add to it. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-child-classes',
    imports: [MatButton, RouterLink],
    template: `
        <section class="card" [attr.aria-label]="child().name">
            <h2>{{ child().name }}</h2>
            @if (current().length > 0) {
                <ul>
                    @for (class of current(); track class.id) {
                        <li>
                            <h3>{{ class.title }}</h3>
                            <p>{{ when(class) }}</p>
                            <p class="muted">{{ where(class) }}</p>
                            @if (class.extras.length > 0) {
                                <p class="muted">
                                    With {{ class.extras.join(', ') }}
                                </p>
                            }
                            @if (
                                class.openEnrollmentId && class.hasMoreExtras
                            ) {
                                <a
                                    mat-button
                                    class="extras"
                                    [routerLink]="addendum(class)"
                                    [attr.aria-label]="
                                        'Add extras to ' + class.title
                                    "
                                    >Add extras</a
                                >
                            }
                        </li>
                    }
                </ul>
            } @else {
                <p>Not in any classes right now.</p>
            }
            @if (addClassLink(); as link) {
                <a mat-stroked-button [routerLink]="link">Add a class</a>
            }
            @if (past().length > 0) {
                <details>
                    <summary>
                        {{ past().length }} past
                        {{ past().length === 1 ? 'class' : 'classes' }}
                    </summary>
                    <ul>
                        @for (class of past(); track class.id) {
                            <li>
                                {{ class.title }}
                                <span class="muted">{{ dates(class) }}</span>
                            </li>
                        }
                    </ul>
                </details>
            }
        </section>
    `,
    styleUrl: '../../account.css',
    styles: `
        .extras {
            margin-left: -12px;
        }
        details ul {
            gap: 8px;
            margin-top: 10px;
        }
        summary {
            min-height: 44px;
            align-content: center;
            color: var(--sol-primary);
            font-weight: 700;
            cursor: pointer;
        }
    `,
})
export class ChildClassesComponent {
    readonly child = input.required<EnrolledChild>();
    readonly canEnroll = input.required<boolean>();
    /** Undefined until we know, so the button doesn't change under a finger. */
    readonly isNewEnrollmentOpen = input.required<boolean | undefined>();

    protected readonly current = computed(() =>
        this.child().classes.filter((aClass) => !isOver(aClass))
    );
    protected readonly past = computed(() =>
        this.child().classes.filter(isOver).reverse()
    );
    protected readonly addClassLink = computed(() => {
        const isNew = this.isNewEnrollmentOpen();
        if (isNew === undefined || !this.canEnroll()) return undefined;
        if (isNew) return ['/enroll/add', this.child().id];
        const open = this.child().classes.find(
            ({ openEnrollmentId }) => openEnrollmentId
        );
        return open && this.addendum(open);
    });

    protected addendum({ openEnrollmentId }: EnrolledClass): Array<string> {
        return ['/classes/enrollment/addendum', openEnrollmentId ?? ''];
    }

    protected when({ weekday, dailyTimes }: EnrolledClass): string {
        return [describeDays(weekday), dailyTimes].filter(Boolean).join(', ');
    }

    protected where(aClass: EnrolledClass): string {
        return [describeDates(aClass), aClass.location]
            .filter(Boolean)
            .join(' · ');
    }

    protected readonly dates = describeDates;
}
