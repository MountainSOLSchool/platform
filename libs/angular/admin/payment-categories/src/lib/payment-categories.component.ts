import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import type {
    PaymentCategory,
    PaymentCategoryInput,
} from '@sol/ts/firebase/api-types';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';

/** `key` is a stable client-side identity for tracking rows as they move. */
type EditableCategory = PaymentCategoryInput & { system: boolean; key: string };

let nextNewKey = 0;

type SaveState =
    | { status: 'idle' }
    | { status: 'saving' }
    | { status: 'saved' }
    | { status: 'error'; message: string };

@Component({
    selector: 'sol-payment-categories',
    imports: [
        FormsModule,
        MatButtonModule,
        MatCardModule,
        MatCheckboxModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatProgressSpinnerModule,
        MatSlideToggleModule,
        MatTooltipModule,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="page">
            <h1>Payment Categories</h1>
            <p class="hint">
                Every payment is tagged with one of these categories, in the
                portal and in Braintree. Categories marked "On payment form"
                appear in the Make Payment dropdown. Donations, class tuition
                and medic sign-ups are tagged automatically. Categories can be
                deactivated but not deleted, because past payments use them.
            </p>

            @if (resource.isLoading() && rows().length === 0) {
                <mat-spinner diameter="40" />
            } @else {
                @for (row of rows(); track row.key; let i = $index) {
                    <mat-card class="row" [class.inactive]="!row.active">
                        <div class="order">
                            <button
                                mat-icon-button
                                matTooltip="Move up"
                                aria-label="Move up"
                                [disabled]="i === 0"
                                (click)="move(i, -1)"
                            >
                                <mat-icon>arrow_upward</mat-icon>
                            </button>
                            <button
                                mat-icon-button
                                matTooltip="Move down"
                                aria-label="Move down"
                                [disabled]="i === rows().length - 1"
                                (click)="move(i, 1)"
                            >
                                <mat-icon>arrow_downward</mat-icon>
                            </button>
                        </div>
                        <mat-form-field subscriptSizing="dynamic">
                            <mat-label>Name</mat-label>
                            <input
                                matInput
                                [ngModel]="row.name"
                                (ngModelChange)="patch(i, { name: $event })"
                            />
                        </mat-form-field>
                        <mat-form-field class="grow" subscriptSizing="dynamic">
                            <mat-label>Description (optional)</mat-label>
                            <input
                                matInput
                                [ngModel]="row.description ?? ''"
                                (ngModelChange)="
                                    patch(i, { description: $event })
                                "
                            />
                        </mat-form-field>
                        <mat-checkbox
                            [checked]="row.showOnPaymentForm"
                            (change)="
                                patch(i, { showOnPaymentForm: $event.checked })
                            "
                            >On payment form</mat-checkbox
                        >
                        <mat-slide-toggle
                            [checked]="row.active"
                            [disabled]="row.system"
                            [matTooltip]="
                                row.system
                                    ? 'Used automatically, so it stays active'
                                    : ''
                            "
                            (change)="patch(i, { active: $event.checked })"
                            >Active</mat-slide-toggle
                        >
                    </mat-card>
                }

                <div class="actions">
                    <button mat-stroked-button (click)="add()">
                        <mat-icon>add</mat-icon> Add category
                    </button>
                    <button
                        mat-flat-button
                        color="primary"
                        [disabled]="!canSave()"
                        (click)="save()"
                    >
                        Save changes
                    </button>
                    @if (validationMessage()) {
                        <span class="err">{{ validationMessage() }}</span>
                    }
                    @switch (saveState().status) {
                        @case ('saving') {
                            <mat-spinner diameter="24" />
                        }
                        @case ('saved') {
                            <span class="ok">Saved</span>
                        }
                        @case ('error') {
                            <span class="err" role="alert">{{
                                saveErrorMessage()
                            }}</span>
                        }
                    }
                </div>
            }
        </div>
    `,
    styles: `
        .page {
            max-width: 1000px;
            margin: 2rem auto;
            padding: 0 1rem;
        }
        .hint {
            color: var(--sol-on-surface-variant);
        }
        .row {
            display: flex;
            flex-direction: row;
            align-items: center;
            gap: 1rem;
            padding: 0.5rem 1rem;
            margin-bottom: 0.5rem;
            flex-wrap: wrap;
        }
        .row.inactive {
            opacity: 0.6;
        }
        .order {
            display: flex;
        }
        .grow {
            flex: 1;
            min-width: 200px;
        }
        .actions {
            display: flex;
            gap: 1rem;
            align-items: center;
            margin-top: 1rem;
        }
        .ok {
            color: var(--sol-primary);
        }
        .err {
            color: var(--sol-error);
        }
    `,
})
export class PaymentCategoriesComponent {
    readonly #api = inject(MountainSolApiService);

    readonly resource = rxResource({
        stream: () => this.#api.getPaymentCategories(undefined as never),
    });

    readonly rows = linkedSignal<EditableCategory[]>(() =>
        (this.resource.value()?.categories ?? []).map(toEditable)
    );

    readonly saveState = signal<SaveState>({ status: 'idle' });

    readonly saveErrorMessage = computed(() => {
        const state = this.saveState();
        return state.status === 'error' ? state.message : '';
    });

    readonly validationMessage = computed(() => {
        const names = this.rows().map((r) => r.name.trim().toLowerCase());
        if (names.some((n) => n.length === 0)) {
            return 'Every category needs a name.';
        }
        if (new Set(names).size !== names.length) {
            return 'Category names must be unique.';
        }
        return '';
    });

    readonly canSave = computed(
        () =>
            this.saveState().status !== 'saving' &&
            this.validationMessage() === ''
    );

    patch(index: number, changes: Partial<EditableCategory>) {
        this.rows.update((rows) =>
            rows.map((r, i) => (i === index ? { ...r, ...changes } : r))
        );
        this.saveState.set({ status: 'idle' });
    }

    move(index: number, delta: number) {
        this.rows.update((rows) => {
            const next = [...rows];
            [next[index], next[index + delta]] = [
                next[index + delta],
                next[index],
            ];
            return next;
        });
        this.saveState.set({ status: 'idle' });
    }

    add() {
        this.rows.update((rows) => [
            ...rows,
            {
                name: '',
                active: true,
                order: rows.length,
                showOnPaymentForm: true,
                system: false,
                key: `new-${nextNewKey++}`,
            },
        ]);
    }

    async save() {
        this.saveState.set({ status: 'saving' });
        try {
            const { categories } = await firstValueFrom(
                this.#api.savePaymentCategories({
                    categories: this.rows().map((row) => ({
                        id: row.id,
                        name: row.name,
                        description: row.description,
                        active: row.active,
                        order: row.order,
                        showOnPaymentForm: row.showOnPaymentForm,
                    })),
                })
            );
            this.rows.set(categories.map(toEditable));
            this.saveState.set({ status: 'saved' });
        } catch {
            this.saveState.set({
                status: 'error',
                message: 'Could not save categories. Please try again.',
            });
        }
    }
}

function toEditable(category: PaymentCategory): EditableCategory {
    return { ...category, key: category.id };
}
