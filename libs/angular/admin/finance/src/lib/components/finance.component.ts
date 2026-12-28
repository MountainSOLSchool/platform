import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import {
    DataGridComponent,
    GridCellDirective,
    matchesSearch,
    RowNote,
    TotalChip,
    TotalChipsComponent,
} from '@sol/angular/data-grid';
import { SolToastService } from '@sol/angular/toast';
import {
    netAmount,
    UNCOLLECTED_STATUSES,
    type FinanceTransaction,
    type GetFinanceTransactionsResponse,
    type PaymentCategory,
} from '@sol/ts/firebase/api-types';

import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';

import { FINANCE_COLUMNS } from '../utilities/finance-table';

type Preset = 'this-month' | 'last-month' | 'ytd' | 'last-year' | 'custom';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function presetRange(preset: Preset, now = new Date()) {
    const y = now.getFullYear();
    const m = now.getMonth();
    switch (preset) {
        case 'last-month':
            return {
                from: ymd(new Date(y, m - 1, 1)),
                to: ymd(new Date(y, m, 0)),
            };
        case 'ytd':
            return { from: ymd(new Date(y, 0, 1)), to: ymd(now) };
        case 'last-year':
            return {
                from: ymd(new Date(y - 1, 0, 1)),
                to: ymd(new Date(y - 1, 11, 31)),
            };
        default:
            return { from: ymd(new Date(y, m, 1)), to: ymd(now) };
    }
}

@Component({
    selector: 'sol-finance',
    imports: [
        CurrencyPipe,
        DataGridComponent,
        FormsModule,
        GridCellDirective,
        MatDividerModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatMenuModule,
        MatProgressBarModule,
        MatSelectModule,
        MatTooltipModule,
        TotalChipsComponent,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './finance.component.html',
    styleUrl: './finance.component.scss',
})
export class FinanceComponent {
    readonly #api = inject(MountainSolApiService);
    readonly #toast = inject(SolToastService);

    readonly columns = FINANCE_COLUMNS;
    readonly transactionId = ({ id }: FinanceTransaction) => id;

    readonly preset = signal<Preset>('this-month');
    readonly from = linkedSignal(() => presetRange(this.preset()).from);
    readonly to = linkedSignal(() => presetRange(this.preset()).to);

    readonly categoryFilter = signal<string[]>([]);
    readonly methodFilter = signal<'' | FinanceTransaction['method']>('');
    readonly search = signal('');

    readonly resource = rxResource({
        params: () => ({ from: this.from(), to: this.to() }),
        stream: ({ params }) =>
            this.#api.getFinanceTransactions({
                from: new Date(`${params.from}T00:00:00`).toISOString(),
                to: new Date(`${params.to}T23:59:59.999`).toISOString(),
            }),
    });

    /** Last loaded data, kept on screen while a new range loads. */
    readonly data = linkedSignal<
        GetFinanceTransactionsResponse | undefined,
        GetFinanceTransactionsResponse | undefined
    >({
        source: () => this.resource.value(),
        computation: (value, previous) => value ?? previous?.value,
    });

    /** Category changes made here, applied on top of the loaded rows. */
    readonly #categoryEdits = signal(new Map<string, string>());

    readonly categories = computed<PaymentCategory[]>(
        () => this.data()?.categories ?? []
    );

    readonly transactions = computed<FinanceTransaction[]>(() => {
        const edits = this.#categoryEdits();
        const names = new Map(this.categories().map((c) => [c.id, c.name]));
        return (this.data()?.transactions ?? []).map((t) => {
            const edited = edits.get(t.id);
            return edited === undefined
                ? t
                : {
                      ...t,
                      categoryId: edited,
                      categoryName: names.get(edited) ?? 'Uncategorized',
                      categoryOverridden: true,
                  };
        });
    });

    readonly rows = computed(() => {
        const categories = new Set(this.categoryFilter());
        const method = this.methodFilter();
        const search = this.search();
        return this.transactions().filter(
            (t) =>
                (!categories.size || categories.has(t.categoryId)) &&
                (!method || t.method === method) &&
                matchesSearch(t, FINANCE_COLUMNS, search)
        );
    });

    readonly totals = computed(() => {
        const byCategory = new Map<string, TotalChip & { amount: number }>();
        for (const t of this.transactions()) {
            const entry = byCategory.get(t.categoryId) ?? {
                id: t.categoryId,
                name: t.categoryName,
                amount: 0,
                count: 0,
            };
            entry.amount += netAmount(t);
            entry.count += 1;
            byCategory.set(t.categoryId, entry);
        }
        return [...byCategory.values()].sort((a, b) => b.amount - a.amount);
    });

    readonly filteredNet = computed(() =>
        this.rows().reduce((sum, t) => sum + netAmount(t), 0)
    );

    async setCategory(t: FinanceTransaction, categoryId: string) {
        const previous = this.#categoryEdits().get(t.id);
        this.#updateEdit(t.id, categoryId);
        try {
            await firstValueFrom(
                this.#api.setTransactionCategory({ id: t.id, categoryId })
            );
        } catch {
            this.#updateEdit(t.id, previous);
            this.#toast.add({
                severity: 'error',
                summary: 'Could not change the category',
            });
        }
    }

    /** Drops this page's change, restoring the record's own category. */
    async undoCategory(t: FinanceTransaction) {
        try {
            await firstValueFrom(
                this.#api.setTransactionCategory({ id: t.id, categoryId: '' })
            );
            this.#updateEdit(t.id, undefined);
            this.resource.reload();
        } catch {
            this.#toast.add({
                severity: 'error',
                summary: 'Could not undo the category change',
            });
        }
    }

    readonly rowNote = (t: FinanceTransaction): RowNote | undefined =>
        t.braintreeStatus && UNCOLLECTED_STATUSES.includes(t.braintreeStatus)
            ? {
                  look: 'crossed-out',
                  why: 'No money collected; counts as $0 in totals',
              }
            : undefined;

    #updateEdit(id: string, categoryId: string | undefined) {
        this.#categoryEdits.update((edits) => {
            const next = new Map(edits);
            if (categoryId === undefined) {
                next.delete(id);
            } else {
                next.set(id, categoryId);
            }
            return next;
        });
    }
}
