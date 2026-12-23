import {
    ChangeDetectionStrategy,
    Component,
    computed,
    HostListener,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import { SolToastService } from '@sol/angular/toast';
import {
    netAmount,
    UNCOLLECTED_STATUSES,
    type FinanceTransaction,
    type GetFinanceTransactionsResponse,
    type PaymentCategory,
} from '@sol/ts/firebase/api-types';

import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';

import {
    CellPoint,
    FINANCE_COLUMNS,
    formatDate,
    fullRange,
    inRange,
    rangeBetween,
    toCsv,
    toTsv,
} from '../utilities/finance-table';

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
        FormsModule,
        MatButtonModule,
        MatDividerModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatMenuModule,
        MatProgressBarModule,
        MatSelectModule,
        MatTooltipModule,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './finance.component.html',
    styleUrl: './finance.component.scss',
})
export class FinanceComponent {
    readonly #api = inject(MountainSolApiService);
    readonly #toast = inject(SolToastService);

    readonly columns = FINANCE_COLUMNS;
    readonly formatDate = formatDate;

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
        const q = this.search().trim().toLowerCase();
        return this.transactions().filter(
            (t) =>
                (!categories.size || categories.has(t.categoryId)) &&
                (!method || t.method === method) &&
                (!q ||
                    FINANCE_COLUMNS.some((c) =>
                        c.value(t).toLowerCase().includes(q)
                    ))
        );
    });

    readonly totals = computed(() => {
        const byCategory = new Map<
            string,
            { id: string; name: string; net: number; count: number }
        >();
        for (const t of this.transactions()) {
            const entry = byCategory.get(t.categoryId) ?? {
                id: t.categoryId,
                name: t.categoryName,
                net: 0,
                count: 0,
            };
            entry.net += netAmount(t);
            entry.count += 1;
            byCategory.set(t.categoryId, entry);
        }
        return [...byCategory.values()].sort((a, b) => b.net - a.net);
    });

    readonly filteredNet = computed(() =>
        this.rows().reduce((sum, t) => sum + netAmount(t), 0)
    );

    // Selection resets whenever the visible rows change.
    readonly anchor = linkedSignal<FinanceTransaction[], CellPoint | undefined>(
        {
            source: this.rows,
            computation: () => undefined,
        }
    );
    readonly focus = linkedSignal<FinanceTransaction[], CellPoint | undefined>({
        source: this.rows,
        computation: () => undefined,
    });
    readonly selection = computed(() => {
        const a = this.anchor();
        const f = this.focus();
        return a && f ? rangeBetween(a, f) : undefined;
    });
    readonly selectionSize = computed(() => {
        const s = this.selection();
        return s
            ? (s.rowEnd - s.rowStart + 1) * (s.colEnd - s.colStart + 1)
            : 0;
    });
    #dragging = false;

    isSelected(row: number, col: number) {
        return inRange(this.selection(), row, col);
    }

    onCellMouseDown(event: MouseEvent, row: number, col: number) {
        if (event.button !== 0) {
            return;
        }
        event.preventDefault();
        if (!event.shiftKey || !this.anchor()) {
            this.anchor.set({ row, col });
        }
        this.focus.set({ row, col });
        this.#dragging = true;
    }

    onCellMouseEnter(row: number, col: number) {
        if (this.#dragging) {
            this.focus.set({ row, col });
        }
    }

    selectRow(event: MouseEvent, row: number) {
        const anchor = this.anchor();
        const anchorRow = event.shiftKey && anchor ? anchor.row : row;
        this.anchor.set({ row: anchorRow, col: 0 });
        this.focus.set({ row, col: FINANCE_COLUMNS.length - 1 });
    }

    @HostListener('document:mouseup')
    endDrag() {
        this.#dragging = false;
    }

    onGridKeydown(event: KeyboardEvent) {
        const focus = this.focus();
        const moves: Record<string, [number, number]> = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
        };
        if ((event.metaKey || event.ctrlKey) && event.key === 'a') {
            event.preventDefault();
            this.anchor.set({ row: 0, col: 0 });
            this.focus.set({
                row: this.rows().length - 1,
                col: FINANCE_COLUMNS.length - 1,
            });
        } else if (event.key === 'Escape') {
            this.anchor.set(undefined);
            this.focus.set(undefined);
        } else if (moves[event.key] && this.rows().length) {
            event.preventDefault();
            const [dr, dc] = moves[event.key];
            const start = focus ?? { row: 0, col: 0 };
            const next = {
                row: Math.max(
                    0,
                    Math.min(this.rows().length - 1, start.row + dr)
                ),
                col: Math.max(
                    0,
                    Math.min(FINANCE_COLUMNS.length - 1, start.col + dc)
                ),
            };
            if (!event.shiftKey || !this.anchor()) {
                this.anchor.set(next);
            }
            this.focus.set(next);
        }
    }

    /** Native Cmd/Ctrl+C on the grid copies the selected cells. */
    onGridCopy(event: ClipboardEvent) {
        const selection = this.selection();
        if (selection && event.clipboardData) {
            event.preventDefault();
            event.clipboardData.setData(
                'text/plain',
                toTsv(this.rows(), selection)
            );
            this.#copied(`${this.selectionSize()} cells`);
        }
    }

    async copySelection() {
        const selection = this.selection();
        if (selection) {
            await this.#write(
                toTsv(this.rows(), selection),
                `${this.selectionSize()} cells`
            );
        }
    }

    async copyAll() {
        if (this.rows().length) {
            await this.#write(
                toTsv(this.rows(), fullRange(this.rows().length), true),
                `${this.rows().length} rows with headers`
            );
        }
    }

    async copyRow(row: number) {
        await this.#write(
            toTsv(this.rows(), {
                rowStart: row,
                rowEnd: row,
                colStart: 0,
                colEnd: FINANCE_COLUMNS.length - 1,
            }),
            '1 row'
        );
    }

    downloadCsv() {
        const blob = new Blob(['﻿' + toCsv(this.rows())], {
            type: 'text/csv;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `mountain-sol-finance-${this.from()}-to-${this.to()}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    }

    toggleCategory(id: string) {
        this.categoryFilter.update((ids) =>
            ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
        );
    }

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

    isUncollected(t: FinanceTransaction) {
        return (
            !!t.braintreeStatus &&
            UNCOLLECTED_STATUSES.includes(t.braintreeStatus)
        );
    }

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

    async #write(text: string, what: string) {
        try {
            await navigator.clipboard.writeText(text);
            this.#copied(what);
        } catch {
            this.#toast.add({
                severity: 'error',
                summary: 'Copy failed',
                detail: 'Select cells and press Ctrl/Cmd+C instead',
            });
        }
    }

    #copied(what: string) {
        this.#toast.add({
            severity: 'success',
            summary: `Copied ${what}`,
            detail: 'Paste into Google Sheets',
            life: 2500,
        });
    }
}
