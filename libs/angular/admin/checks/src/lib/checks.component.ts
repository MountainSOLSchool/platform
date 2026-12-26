import { CurrencyPipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { requestOrThrow } from '@sol/angular/request';
import { schoolDay } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { GetChecksResponse } from '@sol/ts/firebase/api-types';
import { CheckCardComponent } from './check-card.component';
import { CheckInstructionsComponent } from './check-instructions.component';

/** Who owes a check, how much, and since when. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-checks',
    imports: [
        CheckCardComponent,
        CheckInstructionsComponent,
        CurrencyPipe,
        MatButton,
        MatButtonToggle,
        MatButtonToggleGroup,
    ],
    template: `
        <h1>Checks</h1>
        @if (answer(); as answer) {
            @if (!canUse()) {
                <p class="notice" role="status">
                    <b>Families can't pay by check yet.</b> Fill in "What
                    families are told" below first.
                </p>
            }
            <mat-button-toggle-group
                aria-label="Which checks to show"
                [value]="showing()"
                (change)="showing.set($event.value)"
            >
                <mat-button-toggle value="owed">
                    Owed ({{ owed().length }})
                </mat-button-toggle>
                <mat-button-toggle value="received">
                    Received ({{ received().length }})
                </mat-button-toggle>
            </mat-button-toggle-group>
            @if (showing() === 'owed' && owed().length > 0) {
                <p>
                    <b>{{ totalOwed() | currency }}</b> owed.
                    @if (late(); as late) {
                        <b class="late">{{ late }} late.</b>
                    }
                </p>
            }
            @for (check of shown(); track check.checkoutId) {
                <sol-check-card
                    [check]="check"
                    [today]="today"
                    [canRemind]="canUse()"
                    (changed)="checks.reload()"
                />
            } @empty {
                <p>
                    {{
                        showing() === 'owed'
                            ? 'Nobody owes a check.'
                            : 'No checks received yet.'
                    }}
                </p>
            }
            <sol-check-instructions
                [instructions]="answer.instructions"
                (saved)="checks.reload()"
            />
        } @else if (checks.error()) {
            <p role="alert">We couldn't load the checks.</p>
            <button mat-stroked-button type="button" (click)="checks.reload()">
                Try again
            </button>
        } @else {
            <p role="status">Loading…</p>
        }
    `,
    styles: `
        :host {
            display: block;
            max-width: 800px;
            margin: 2rem auto;
            padding: 0 1rem;
            /* Big enough to tap, on every button in the page. */
            --mat-button-filled-container-height: 44px;
            --mat-button-outlined-container-height: 44px;
            --mat-button-text-container-height: 44px;
            --mat-button-toggle-height: 44px;
        }
        sol-check-card,
        sol-check-instructions {
            margin-top: 1rem;
        }
        .notice {
            padding: 1rem;
            border-radius: 8px;
            background: var(--sol-surface-variant);
        }
        .late {
            color: var(--sol-error);
        }
    `,
})
export class ChecksComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    protected readonly today = schoolDay(Date.now());
    protected readonly showing = signal<'owed' | 'received'>('owed');

    protected readonly checks = rxResource({
        stream: () =>
            requestOrThrow<GetChecksResponse>(
                this.functions,
                'checks/getChecks'
            ),
    });
    protected readonly answer = computed(() =>
        this.checks.hasValue() ? this.checks.value() : undefined
    );
    protected readonly canUse = computed(() => {
        const { payTo, mailTo } = this.answer()?.instructions ?? {};
        return !!payTo && !!mailTo;
    });
    /** The server sorts them, so the latest ones come first. */
    protected readonly owed = computed(() =>
        (this.answer()?.checks ?? []).filter(({ received }) => !received)
    );
    protected readonly received = computed(() =>
        (this.answer()?.checks ?? [])
            .filter(({ received }) => received)
            .sort((a, b) =>
                (b.received?.on ?? '').localeCompare(a.received?.on ?? '')
            )
    );
    protected readonly shown = computed(() =>
        this.showing() === 'owed' ? this.owed() : this.received()
    );
    protected readonly totalOwed = computed(() =>
        this.owed().reduce((sum, { amount }) => sum + amount, 0)
    );
    protected readonly late = computed(
        () => this.owed().filter(({ dueOn }) => dueOn < this.today).length
    );
}
