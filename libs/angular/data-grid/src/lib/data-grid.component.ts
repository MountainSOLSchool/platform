import { CurrencyPipe, NgTemplateOutlet } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    ElementRef,
    inject,
    input,
    linkedSignal,
    signal,
    viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { map } from 'rxjs';
import { SolToastService } from '@sol/angular/toast';
import {
    GridActionsDirective,
    GridCardDirective,
    GridCellDirective,
} from './data-grid-templates';
import {
    CellPoint,
    GridColumn,
    GridSort,
    inRange,
    nextSort,
    rangeBetween,
    sortRows,
    toCsv,
    toTsv,
    toTsvWithHeaders,
} from './grid-data';

/** Sets a row apart, and says why when hovered. */
export interface RowNote {
    look: 'dimmed' | 'crossed-out';
    why?: string;
}

const MOVES: Record<string, [number, number]> = {
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1],
};

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));

/**
 * A table that works like a spreadsheet: select cells by clicking, dragging or
 * with the arrow keys, and copy them into Google Sheets. What's exported is what
 * the page passes in `rows`, so the page's filters apply.
 */
@Component({
    selector: 'sol-data-grid',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        CurrencyPipe,
        MatButtonModule,
        MatIconModule,
        MatTooltipModule,
        NgTemplateOutlet,
    ],
    templateUrl: './data-grid.component.html',
    styleUrl: './data-grid.component.scss',
    host: { '(document:mouseup)': 'endDrag()' },
})
export class DataGridComponent<T extends object> {
    readonly #toast = inject(SolToastService);

    readonly rows = input.required<ReadonlyArray<T>>();
    readonly columns = input.required<ReadonlyArray<GridColumn<T>>>();
    readonly label = input.required<string>();
    /** Without `.csv`. */
    readonly fileName = input.required<string>();
    readonly emptyText = input.required<string>();
    readonly isLoading = input(false);
    /**
     * Drawing every row of a long list makes searching and sorting slow, so draw
     * this many and offer more. Copying all and downloading still cover every row.
     */
    readonly rowsAtATime = input(Infinity);
    readonly isSortable = input(false, { transform: booleanAttribute });
    readonly rowId = input<(row: T) => unknown>((row) => row);
    readonly rowNote = input<(row: T) => RowNote | undefined>(() => undefined);

    protected readonly actions = contentChild(GridActionsDirective);
    protected readonly card = contentChild(GridCardDirective);
    protected readonly cells = contentChildren(GridCellDirective);
    protected readonly cellTemplates = computed(
        () => new Map(this.cells().map((c) => [c.key(), c.template]))
    );
    protected readonly grid = viewChild<ElementRef<HTMLElement>>('grid');

    readonly #isPhone = toSignal(
        inject(BreakpointObserver)
            .observe('(max-width: 699px)')
            .pipe(map(({ matches }) => matches)),
        { initialValue: false }
    );
    protected readonly showsCards = computed(
        () => this.#isPhone() && !!this.card()
    );

    readonly sort = signal<GridSort | undefined>(undefined);
    readonly sorted = computed(() =>
        sortRows(this.rows(), this.columns(), this.sort())
    );

    readonly #batches = signal(1);
    protected readonly drawn = computed(() =>
        this.sorted().slice(0, this.#batches() * this.rowsAtATime())
    );
    protected readonly nextBatch = computed(() =>
        Math.min(this.rowsAtATime(), this.sorted().length - this.drawn().length)
    );

    // Selection resets whenever the visible rows change.
    readonly #anchor = linkedSignal<Array<T>, CellPoint | undefined>({
        source: this.sorted,
        computation: () => undefined,
    });
    readonly #focus = linkedSignal<Array<T>, CellPoint | undefined>({
        source: this.sorted,
        computation: () => undefined,
    });
    readonly selection = computed(() => {
        const a = this.#anchor();
        const f = this.#focus();
        return a && f ? rangeBetween(a, f) : undefined;
    });
    readonly selectionSize = computed(() => {
        const s = this.selection();
        return s
            ? (s.rowEnd - s.rowStart + 1) * (s.colEnd - s.colStart + 1)
            : 0;
    });
    #isDragging = false;

    protected isSelected(row: number, col: number) {
        return inRange(this.selection(), row, col);
    }

    protected showMore() {
        this.#batches.update((batches) => batches + 1);
    }

    protected ariaSort(key: string) {
        const sort = this.sort();
        return !this.isSortable()
            ? null
            : sort?.key !== key
              ? 'none'
              : sort.direction === 'asc'
                ? 'ascending'
                : 'descending';
    }

    protected sortBy(key: string) {
        this.sort.update((sort) => nextSort(sort, key));
    }

    protected onCellMouseDown(event: MouseEvent, row: number, col: number) {
        if (event.button !== 0) {
            return;
        }
        // Stops text selection, but also focus, which Ctrl/⌘+C needs.
        event.preventDefault();
        this.grid()?.nativeElement.focus({ preventScroll: true });
        if (!event.shiftKey || !this.#anchor()) {
            this.#anchor.set({ row, col });
        }
        this.#focus.set({ row, col });
        this.#isDragging = true;
    }

    protected onCellMouseEnter(row: number, col: number) {
        if (this.#isDragging) {
            this.#focus.set({ row, col });
        }
    }

    protected endDrag() {
        this.#isDragging = false;
    }

    protected selectRow(event: MouseEvent, row: number) {
        const anchor = this.#anchor();
        const anchorRow = event.shiftKey && anchor ? anchor.row : row;
        this.#anchor.set({ row: anchorRow, col: 0 });
        this.#focus.set({ row, col: this.columns().length - 1 });
    }

    protected onKeydown(event: KeyboardEvent) {
        const lastRow = this.sorted().length - 1;
        const lastCol = this.columns().length - 1;
        const move = MOVES[event.key];
        if (event.key === 'Escape') {
            this.#anchor.set(undefined);
            this.#focus.set(undefined);
        } else if (lastRow < 0) {
            return;
        } else if ((event.metaKey || event.ctrlKey) && event.key === 'a') {
            event.preventDefault();
            this.#anchor.set({ row: 0, col: 0 });
            this.#focus.set({ row: lastRow, col: lastCol });
        } else if (move) {
            event.preventDefault();
            const start = this.#focus() ?? { row: 0, col: 0 };
            const next = {
                row: clamp(start.row + move[0], this.drawn().length - 1),
                col: clamp(start.col + move[1], lastCol),
            };
            if (!event.shiftKey || !this.#anchor()) {
                this.#anchor.set(next);
            }
            this.#focus.set(next);
        }
    }

    /** Native Cmd/Ctrl+C on the grid copies the selected cells. */
    protected onCopy(event: ClipboardEvent) {
        const selection = this.selection();
        if (selection && event.clipboardData) {
            event.preventDefault();
            event.clipboardData.setData(
                'text/plain',
                toTsv(this.sorted(), this.columns(), selection)
            );
            this.#copied(`${this.selectionSize()} cells`);
        }
    }

    protected async copySelection() {
        const selection = this.selection();
        if (selection) {
            await this.#write(
                toTsv(this.sorted(), this.columns(), selection),
                `${this.selectionSize()} cells`
            );
        }
    }

    protected async copyAll() {
        await this.#write(
            toTsvWithHeaders(this.sorted(), this.columns()),
            `${this.sorted().length} ${this.sorted().length === 1 ? 'row' : 'rows'} with headers`
        );
    }

    protected async copyRow(row: T) {
        await this.#write(toTsv([row], this.columns()), '1 row');
    }

    protected downloadCsv() {
        // The byte order mark makes Excel read accents correctly.
        const blob = new Blob(
            ['\uFEFF' + toCsv(this.sorted(), this.columns())],
            { type: 'text/csv;charset=utf-8' }
        );
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${this.fileName()}.csv`;
        link.click();
        URL.revokeObjectURL(url);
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
