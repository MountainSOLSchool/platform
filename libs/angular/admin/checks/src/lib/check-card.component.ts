import { CurrencyPipe, DatePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    linkedSignal,
    output,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { CheckAnswer, FamilyCheck } from '@sol/ts/firebase/api-types';
import { firstValueFrom } from 'rxjs';

type CardState =
    | { status: 'idle' | 'receiving' | 'reminding' | 'undoing' | 'saving' }
    | { status: 'error'; message: string };

const REFUSALS = {
    changed:
        'This check changed since the page loaded, so nothing was saved. Reload the page and look again.',
    moneyReturned:
        'Some of this money was already given back, so it has to stay received. Email david@mountainsol.org if that is wrong.',
    remindedToday: 'They were already sent a reminder today.',
};

/** One family's check, and what staff can do about it. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-check-card',
    imports: [
        CurrencyPipe,
        DatePipe,
        MatButton,
        MatCard,
        MatCardContent,
        MatFormField,
        MatInput,
        MatLabel,
        RouterLink,
    ],
    template: `
        @let family = check().payerName || check().email;
        <mat-card role="group" [attr.aria-label]="'Check from ' + family">
            <mat-card-content>
                <div class="top">
                    <h2>{{ family }}</h2>
                    <strong>{{ check().amount | currency }}</strong>
                </div>
                @if (check().received; as received) {
                    <p>
                        Received {{ received.on | date
                        }}{{
                            received.number ? ', check ' + received.number : ''
                        }}. Recorded by {{ received.by }}.
                    </p>
                    @if (check().returned > 0) {
                        <p>{{ check().returned | currency }} given back.</p>
                    }
                } @else {
                    <p [class.late]="isLate()">
                        {{ isLate() ? 'Late. Was due' : 'Due' }}
                        {{ check().dueOn | date }}
                    </p>
                }
                <ul>
                    @for (child of check().children; track $index) {
                        <li>
                            {{ child.name }}: {{ child.classes.join(', ') }} ({{
                                child.amount | currency
                            }})
                        </li>
                    }
                </ul>
                <p class="small">
                    Enrolled {{ check().enrolledAt | date }}.
                    <a class="email" [href]="'mailto:' + check().email">{{
                        check().email
                    }}</a>
                    @if (check().remindedAt; as remindedAt) {
                        <br />Last reminder sent {{ remindedAt | date }}.
                    }
                </p>
                @if (errorMessage(); as message) {
                    <p class="late" role="alert">{{ message }}</p>
                }
                @switch (state().status) {
                    @case ('receiving') {
                        <form (submit)="markReceived($event)">
                            <mat-form-field appearance="outline">
                                <mat-label>Date received</mat-label>
                                <input
                                    matInput
                                    type="date"
                                    required
                                    [max]="today()"
                                    [value]="receivedOn()"
                                    (input)="
                                        receivedOn.set(
                                            $any($event.target).value
                                        )
                                    "
                                />
                            </mat-form-field>
                            <mat-form-field appearance="outline">
                                <mat-label>Check number (optional)</mat-label>
                                <input
                                    matInput
                                    maxlength="30"
                                    autocomplete="off"
                                    [value]="number()"
                                    (input)="
                                        number.set($any($event.target).value)
                                    "
                                />
                            </mat-form-field>
                            <button mat-flat-button type="submit">
                                Save {{ check().amount | currency }} as received
                            </button>
                            <button
                                mat-button
                                type="button"
                                (click)="state.set({ status: 'idle' })"
                            >
                                Back
                            </button>
                        </form>
                    }
                    @case ('reminding') {
                        <p>
                            Email {{ family }} the amount, the due date and
                            where to send it?
                        </p>
                        <button
                            mat-flat-button
                            type="button"
                            (click)="act('checks/sendCheckReminder')"
                        >
                            Yes, send it
                        </button>
                        <button
                            mat-button
                            type="button"
                            (click)="state.set({ status: 'idle' })"
                        >
                            Back
                        </button>
                    }
                    @case ('undoing') {
                        <p>
                            Put this back to owed? Do this if it was a mistake,
                            or if the bank returned the check.
                        </p>
                        <button
                            mat-flat-button
                            type="button"
                            (click)="act('checks/undoCheckReceived')"
                        >
                            Yes, it's still owed
                        </button>
                        <button
                            mat-button
                            type="button"
                            (click)="state.set({ status: 'idle' })"
                        >
                            Back
                        </button>
                    }
                    @case ('saving') {
                        <p role="status">Saving…</p>
                    }
                    @default {
                        @if (check().received) {
                            <button
                                mat-button
                                type="button"
                                (click)="state.set({ status: 'undoing' })"
                            >
                                Not received after all
                            </button>
                        } @else {
                            <button
                                mat-flat-button
                                type="button"
                                (click)="state.set({ status: 'receiving' })"
                            >
                                Mark received
                            </button>
                            <button
                                mat-stroked-button
                                type="button"
                                [disabled]="!canRemind()"
                                (click)="state.set({ status: 'reminding' })"
                            >
                                Send reminder
                            </button>
                            <a mat-button routerLink="/admin/enrollments">
                                Cancel on Enrollments
                            </a>
                        }
                    }
                }
            </mat-card-content>
        </mat-card>
    `,
    styles: `
        :host {
            display: block;
        }
        .top {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 1rem;
        }
        h2 {
            margin: 0;
            overflow-wrap: anywhere;
        }
        strong {
            font-size: 1.4rem;
        }
        .late {
            color: var(--sol-error);
            font-weight: 700;
        }
        .small {
            color: var(--sol-on-surface-variant);
            overflow-wrap: anywhere;
        }
        .email {
            display: inline-block;
            align-content: center;
            min-height: 44px;
        }
        mat-form-field {
            max-width: 100%;
            margin-right: 0.75rem;
        }
        button,
        a[mat-button] {
            margin: 0 0.5rem 0.5rem 0;
        }
    `,
})
export class CheckCardComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    readonly check = input.required<FamilyCheck>();
    /** `yyyy-mm-dd` */
    readonly today = input.required<string>();
    readonly canRemind = input(true);
    readonly changed = output();

    protected readonly receivedOn = linkedSignal(() => this.today());
    protected readonly number = signal('');
    protected readonly state = signal<CardState>({ status: 'idle' });
    protected readonly errorMessage = computed(() => {
        const state = this.state();
        return state.status === 'error' ? state.message : '';
    });
    protected readonly isLate = computed(
        () => this.check().dueOn < this.today()
    );

    protected async markReceived(event: Event): Promise<void> {
        event.preventDefault();
        await this.act('checks/markCheckReceived', {
            amount: this.check().amount,
            receivedOn: this.receivedOn(),
            number: this.number().trim(),
        });
    }

    protected async act(name: string, details: object = {}): Promise<void> {
        this.state.set({ status: 'saving' });
        try {
            const answer = await firstValueFrom(
                requestOrThrow<CheckAnswer>(this.functions, name, {
                    checkoutId: this.check().checkoutId,
                    ...details,
                })
            );
            if ('refused' in answer) {
                this.state.set({
                    status: 'error',
                    message: REFUSALS[answer.refused],
                });
                return;
            }
            this.state.set({ status: 'idle' });
            this.changed.emit();
        } catch {
            this.state.set({
                status: 'error',
                message:
                    "That didn't work. Reload the page to see if it was saved.",
            });
        }
    }
}
