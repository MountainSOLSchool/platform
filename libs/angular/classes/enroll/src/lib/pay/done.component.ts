import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { UsageCountService } from '@sol/angular/usage-counts';
import { describeDates, describeDays } from '../describe-class';
import { EnrollStore } from '../enroll.store';

/** Everyone is in. Also asks the one question that tells us if this works. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-done-step',
    imports: [MatButton, RouterLink],
    template: `
        <div class="page">
            @if (enrolled(); as enrolled) {
                <h1>{{ title() }}</h1>
                <p class="intro">
                    We're emailing a confirmation for each child to
                    {{ enrolled.email }}.
                </p>
                @for (child of enrolled.children; track $index) {
                    <section class="card">
                        <h2>{{ child.firstName }}</h2>
                        @for (class of child.classes; track class.id) {
                            <p>
                                <b>{{ class.title }}</b
                                ><br />{{ describeDays(class.weekday) }},
                                {{ describeDates(class)
                                }}{{
                                    class.dailyTimes
                                        ? ', ' + class.dailyTimes
                                        : ''
                                }}
                            </p>
                        }
                    </section>
                }
                <div role="group" aria-labelledby="ease">
                    <h2 id="ease">How easy was that?</h2>
                    <div class="scores">
                        @for (score of scores; track score) {
                            <button
                                type="button"
                                [attr.aria-pressed]="rating() === score"
                                [disabled]="rating() !== undefined"
                                (click)="rate(score)"
                            >
                                {{ score }}
                            </button>
                        }
                    </div>
                    <p class="ends">
                        <span>Very hard</span><span>Very easy</span>
                    </p>
                    @if (rating()) {
                        <p role="status">
                            Thank you. That helps us fix the hard parts.
                        </p>
                    }
                </div>
            } @else {
                <h1>Your enrollments</h1>
                <p>Everything you've enrolled in is in your account.</p>
            }
        </div>
        <div class="bar">
            <a mat-flat-button routerLink="/account/enrollments"
                >See my enrollments</a
            >
        </div>
    `,
    styleUrls: ['../details/details.css', './done.component.css'],
})
export class DoneComponent {
    private readonly usageCounts = inject(UsageCountService);

    protected readonly enrolled = inject(EnrollStore).enrolled;
    protected readonly describeDays = describeDays;
    protected readonly describeDates = describeDates;

    protected readonly title = computed(() => {
        const names = (this.enrolled()?.children ?? []).map(
            ({ firstName }) => firstName
        );
        return `${new Intl.ListFormat('en-US').format(names)} ${names.length === 1 ? 'is' : 'are'} in!`;
    });

    /** The Single Ease Question, which has a published average of 5.5. */
    protected readonly scores = [1, 2, 3, 4, 5, 6, 7];
    protected readonly rating = signal<number | undefined>(undefined);

    constructor() {
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    protected rate(score: number): void {
        this.rating.set(score);
        this.usageCounts.countEvent(`enroll-ease-${score}`);
    }
}
