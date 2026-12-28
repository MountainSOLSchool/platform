import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import {
    DataGridComponent,
    formatDate,
    formatMoney,
    GridCardDirective,
    GridColumn,
    matchesSearch,
} from '@sol/angular/data-grid';
import { CurrencyPipe, DatePipe } from '@angular/common';

interface MedicEnrollmentRow {
    id: string;
    classId: string;
    className: string;
    studentName: string;
    studentEmail: string;
    transactionId: string;
    amount: number;
    status: string;
    timestamp: string;
}

interface MedicClassOption {
    id: string;
    name: string;
    status: string;
}

const COLUMNS: Array<GridColumn<MedicEnrollmentRow>> = [
    {
        key: 'student',
        header: 'Student Name',
        value: (e) => e.studentName ?? '',
    },
    { key: 'email', header: 'Email', value: (e) => e.studentEmail ?? '' },
    {
        key: 'class',
        header: 'Class',
        wrap: true,
        value: (e) => e.className ?? '',
    },
    {
        key: 'amount',
        header: 'Amount',
        money: true,
        value: (e) => formatMoney(e.amount),
    },
    {
        key: 'transaction',
        header: 'Transaction ID',
        value: (e) => e.transactionId ?? '',
    },
    { key: 'date', header: 'Date', value: (e) => formatDate(e.timestamp) },
];

type EnrollmentState =
    | { status: 'loading' }
    | { status: 'loaded'; enrollments: MedicEnrollmentRow[] }
    | { status: 'error'; message: string };

@Component({
    selector: 'sol-medic-admin-enrollments',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatButtonModule,
        MatInputModule,
        MatProgressSpinnerModule,
        MatSelectModule,
        MatFormFieldModule,
        MatSlideToggleModule,
        CurrencyPipe,
        DataGridComponent,
        DatePipe,
        FormsModule,
        GridCardDirective,
    ],
    styles: [
        `
            :host {
                display: block;
            }
            .spinner-container {
                display: flex;
                justify-content: center;
                padding: 3rem;
            }
            .filters {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 0.75rem 1.5rem;
                margin-bottom: 1rem;
            }
            .filters mat-form-field {
                flex: 1 1 220px;
                max-width: 420px;
            }
            .card-top {
                display: flex;
                justify-content: space-between;
                gap: 12px;
            }
            .about {
                color: var(--sol-on-surface-variant);
                font-size: 15px;
            }
        `,
    ],
    template: `
        <h2>Enrollments</h2>

        <div class="filters">
            <mat-form-field subscriptSizing="dynamic">
                <mat-label>Filter by Class</mat-label>
                <mat-select
                    [value]="selectedClassId()"
                    (selectionChange)="onClassFilterChange($event.value)"
                >
                    <mat-option [value]="null">All Classes</mat-option>
                    @for (cls of filteredClassOptions(); track cls.id) {
                        <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                    }
                </mat-select>
            </mat-form-field>

            <mat-form-field subscriptSizing="dynamic">
                <mat-label>Search</mat-label>
                <input
                    matInput
                    [ngModel]="search()"
                    (ngModelChange)="search.set($event)"
                />
            </mat-form-field>

            <mat-slide-toggle
                [checked]="showArchived()"
                (change)="onShowArchivedChange($event.checked)"
                >Show Archived Classes</mat-slide-toggle
            >
        </div>

        @switch (state().status) {
            @case ('loading') {
                <div class="spinner-container">
                    <mat-spinner diameter="48"></mat-spinner>
                </div>
            }

            @case ('loaded') {
                <sol-data-grid
                    label="Medic enrollments"
                    [rows]="shown()"
                    [columns]="columns"
                    [rowId]="enrollmentId"
                    isSortable
                    fileName="medic-enrollments"
                    emptyText="No enrollments found."
                >
                    <ng-template solGridCard let-e>
                        <div class="card-top">
                            <strong>{{ e.studentName }}</strong>
                            <strong>{{ e.amount | currency }}</strong>
                        </div>
                        <div>{{ e.className }}</div>
                        <div class="about">{{ e.timestamp | date }}</div>
                        <div class="about">{{ e.studentEmail }}</div>
                        <div class="about">
                            Transaction {{ e.transactionId }}
                        </div>
                    </ng-template>
                </sol-data-grid>
            }

            @case ('error') {
                <p style="color: var(--sol-error, red);">
                    {{ errorMessage() }}
                </p>
                <button mat-flat-button (click)="loadEnrollments()">
                    Retry
                </button>
            }
        }
    `,
})
export class MedicAdminEnrollmentsComponent {
    readonly #api = inject(MountainSolApiService);
    readonly #route = inject(ActivatedRoute);

    readonly state = signal<EnrollmentState>({ status: 'loading' });
    readonly selectedClassId = signal<string | null>(null);
    readonly showArchived = signal(false);
    readonly allClassOptions = signal<MedicClassOption[]>([]);
    readonly search = signal('');
    readonly columns = COLUMNS;
    readonly enrollmentId = ({ id }: MedicEnrollmentRow) => id;

    readonly filteredClassOptions = computed(() => {
        const classes = this.allClassOptions();
        return this.showArchived()
            ? classes
            : classes.filter((c) => c.status !== 'archived');
    });

    readonly enrollments = computed(() => {
        const s = this.state();
        return s.status === 'loaded' ? s.enrollments : [];
    });

    readonly shown = computed(() =>
        this.enrollments().filter((e) =>
            matchesSearch(e, COLUMNS, this.search())
        )
    );

    readonly errorMessage = computed(() => {
        const s = this.state();
        return s.status === 'error' ? s.message : '';
    });

    constructor() {
        const id = this.#route.snapshot.paramMap.get('classId');
        if (id) this.selectedClassId.set(id);
        this.loadClassOptions();
        this.loadEnrollments();
    }

    loadClassOptions(): void {
        this.#api.getMedicClassesAdmin(undefined as never).subscribe({
            next: (res) =>
                this.allClassOptions.set(
                    res.classes.map((c) => ({
                        id: c.id,
                        name: c.name,
                        status: c.status,
                    }))
                ),
        });
    }

    loadEnrollments(): void {
        this.state.set({ status: 'loading' });
        this.#api
            .getMedicEnrollments({
                classId: this.selectedClassId() ?? undefined,
            })
            .subscribe({
                next: (res) =>
                    this.state.set({
                        status: 'loaded',
                        enrollments: res.enrollments,
                    }),
                error: () =>
                    this.state.set({
                        status: 'error',
                        message: 'Failed to load enrollments',
                    }),
            });
    }

    onClassFilterChange(classId: string | null): void {
        this.selectedClassId.set(classId);
        this.loadEnrollments();
    }

    onShowArchivedChange(checked: boolean): void {
        this.showArchived.set(checked);
        const current = this.selectedClassId();
        if (current) {
            const stillVisible = this.filteredClassOptions().some(
                (c) => c.id === current
            );
            if (!stillVisible) {
                this.selectedClassId.set(null);
                this.loadEnrollments();
            }
        }
    }
}
