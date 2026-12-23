import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    inject,
    signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { UsageCountService } from '@sol/angular/usage-counts';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    LONGEST_ENROLLMENT_COMMENT,
    type SendEnrollmentCommentResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, fromEvent } from 'rxjs';
import { describeDates, describeDays } from '../describe-class';
import { EnrollStore } from '../enroll.store';
import { CheckDueComponent } from './check-due.component';

const HARDEST_TO_ASK_ABOUT = 4;

/** Everyone is in. Also asks the one question that tells us if this works. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-done-step',
    imports: [CheckDueComponent, MatButton, MatFormField, MatInput, RouterLink],
    template: `
        <div class="page">
            @if (enrolled(); as enrolled) {
                <h1>{{ title() }}</h1>
                <p class="intro">
                    We're emailing a confirmation for each child to
                    {{ enrolled.email }}.
                </p>
                @if (enrolled.check; as check) {
                    <section class="notice" aria-labelledby="check">
                        <h2 id="check">Now send your check</h2>
                        <sol-check-due
                            [check]="check"
                            [amount]="enrolled.total"
                        />
                    </section>
                }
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
                                (click)="rating.set(score)"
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
                @if (sending() === 'sent') {
                    <p class="notice" role="status">
                        <b>Sent.</b> Thank you for telling us.
                    </p>
                } @else if (wasHard()) {
                    <form (submit)="send($event)">
                        <label for="hard">
                            What made it hard? <span>(optional)</span>
                        </label>
                        <p id="hard-hint" class="hint">
                            Staff will see your email address, so they can
                            reply. Please leave out details about your children.
                        </p>
                        <mat-form-field
                            appearance="outline"
                            subscriptSizing="dynamic"
                        >
                            <textarea
                                matInput
                                id="hard"
                                name="hard"
                                rows="4"
                                aria-describedby="hard-hint"
                                [attr.maxlength]="longest"
                                [value]="comment()"
                                (input)="typed($event)"
                            ></textarea>
                        </mat-form-field>
                        @if (sending() === 'failed') {
                            <p role="alert">
                                That didn't send, but you're still enrolled. Try
                                again, or email info&#64;mountainsol.org.
                            </p>
                        }
                        <button
                            mat-stroked-button
                            type="submit"
                            [disabled]="
                                !comment().trim() || sending() === 'sending'
                            "
                        >
                            {{ sending() === 'sending' ? 'Sending…' : 'Send' }}
                        </button>
                    </form>
                }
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
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly document = inject(DOCUMENT);
    private isCounted = false;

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

    protected readonly wasHard = computed(
        () => (this.rating() ?? Infinity) <= HARDEST_TO_ASK_ABOUT
    );

    protected readonly longest = LONGEST_ENROLLMENT_COMMENT;
    protected readonly comment = signal('');
    protected readonly sending = signal<
        'not yet' | 'sending' | 'failed' | 'sent'
    >('not yet');

    constructor() {
        window.scrollTo({ top: 0, behavior: 'instant' });
        // Phones often close a hidden page without another word.
        fromEvent(this.document, 'visibilitychange')
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                if (this.document.visibilityState === 'hidden') this.count();
            });
        inject(DestroyRef).onDestroy(() => this.count());
    }

    protected typed(event: Event): void {
        this.comment.set((event.target as HTMLTextAreaElement).value);
    }

    /** Goes to staff by email. Usage counts never get anything typed. */
    protected async send(event: Event): Promise<void> {
        event.preventDefault();
        const comment = this.comment().trim();
        if (!comment || this.sending() === 'sending') return;
        this.sending.set('sending');
        try {
            const { isSent } = await firstValueFrom(
                requestOrThrow<SendEnrollmentCommentResponse>(
                    this.functions,
                    'sendEnrollmentComment',
                    { score: this.rating(), comment }
                )
            );
            this.sending.set(isSent ? 'sent' : 'failed');
        } catch {
            this.sending.set('failed');
        }
    }

    /** Once, on leaving, so a mis-tap can be put right before then. */
    private count(): void {
        const score = this.rating();
        if (this.isCounted || !score) return;
        this.isCounted = true;
        this.usageCounts.countEvent(`enroll-ease-${score}`);
    }
}
