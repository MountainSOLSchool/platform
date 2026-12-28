import { CurrencyPipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    input,
    model,
} from '@angular/core';

export interface TotalChip {
    id: string;
    name: string;
    count: number;
    amount?: number;
}

/** Totals that filter: click one to show only its rows, more to add theirs. */
@Component({
    selector: 'sol-total-chips',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CurrencyPipe],
    template: `
        @for (t of totals(); track t.id) {
            <button
                type="button"
                [class.on]="selected().includes(t.id)"
                [attr.aria-pressed]="selected().includes(t.id)"
                (click)="toggle(t.id)"
            >
                @if (t.amount === undefined) {
                    <span>{{ t.name }}</span>
                    <strong>{{ t.count }}</strong>
                } @else {
                    <span>{{ t.name }} ({{ t.count }})</span>
                    <strong>{{ t.amount | currency }}</strong>
                }
            </button>
        }
    `,
    styles: `
        :host {
            display: flex;
            flex-wrap: wrap;
            gap: 0.75rem;
            margin-bottom: 0.75rem;
        }
        button {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            min-height: 44px;
            padding: 0.4rem 0.75rem;
            cursor: pointer;
            border: 1px solid var(--sol-input-border);
            border-radius: 8px;
            background: var(--sol-surface);
            font: inherit;
        }
        .on {
            border-color: var(--sol-primary);
            background: var(--sol-surface-variant);
        }
        span {
            font-size: 12px;
            color: var(--sol-on-surface-variant);
        }
    `,
    host: { role: 'group' },
})
export class TotalChipsComponent {
    readonly totals = input.required<ReadonlyArray<TotalChip>>();
    readonly selected = model.required<Array<string>>();

    toggle(id: string) {
        this.selected.update((ids) =>
            ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
        );
    }
}
