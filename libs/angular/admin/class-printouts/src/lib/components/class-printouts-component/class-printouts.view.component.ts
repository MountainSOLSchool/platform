import {
    ChangeDetectionStrategy,
    Component,
    effect,
    inject,
    input,
    output,
    viewChild,
} from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ClassPrintoutsLoadingComponent } from './class-printouts-loading.component';
import { ClassPrintoutRow } from '../../models/class-printout-row.type';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { FormsModule } from '@angular/forms';
import { map } from 'rxjs';
import { RosterStudentComponent } from './roster-student.component';
import type { RosterStudent } from '@sol/ts/firebase/api-types';

@Component({
    selector: 'sol-class-printouts-view',
    template: `<div
            style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 20px"
        >
            <h1>Class Forms and Contacts</h1>
            @let selectedSemesterValue = selectedSemester();
            @let semestersValue = semesters();
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Semester</mat-label>
                <mat-select
                    [disabled]="!selectedSemesterValue"
                    [ngModel]="selectedSemesterValue"
                    (ngModelChange)="selectedSemesterChange.emit($event)"
                >
                    @for (semester of semestersValue; track semester.id) {
                        <mat-option [value]="semester.id">{{
                            semester.name
                        }}</mat-option>
                    }
                </mat-select>
            </mat-form-field>
            @if (!selectedSemesterValue) {
                <mat-progress-spinner
                    mode="indeterminate"
                    diameter="24"
                ></mat-progress-spinner>
            }
        </div>
        @let rowsValue = rows();
        @if (!rowsValue) {
            <sol-class-printouts-skeleton-view></sol-class-printouts-skeleton-view>
        } @else {
            <div style="margin-top: 20px">
                @if (isPhone()) {
                    <ul>
                        @for (row of rowsValue; track row.id) {
                            <li>
                                <button
                                    type="button"
                                    class="class-toggle"
                                    [attr.aria-expanded]="
                                        expandedClassId() === row.id
                                    "
                                    (click)="rowToggle.emit(row.id)"
                                >
                                    <span>
                                        <b>{{ row.title }}</b>
                                        <span class="about">
                                            {{ row.enrolledCount }}
                                            {{
                                                row.enrolledCount === '1'
                                                    ? 'student'
                                                    : 'students'
                                            }}
                                            · {{ row.start }} to {{ row.end }}
                                        </span>
                                    </span>
                                    <mat-icon aria-hidden="true">{{
                                        expandedClassId() === row.id
                                            ? 'expand_less'
                                            : 'expand_more'
                                    }}</mat-icon>
                                </button>
                                @if (expandedClassId() === row.id) {
                                    <div class="class-actions">
                                        <button
                                            mat-stroked-button
                                            type="button"
                                            (click)="downloadClick.emit(row.id)"
                                        >
                                            View Forms
                                        </button>
                                        <button
                                            mat-stroked-button
                                            type="button"
                                            [disabled]="
                                                classIdOfEmailsBeingCopied() ===
                                                row.id
                                            "
                                            (click)="copyEmailsClick.emit(row)"
                                        >
                                            View Emails
                                        </button>
                                    </div>
                                    <ng-container [ngTemplateOutlet]="roster" />
                                }
                            </li>
                        } @empty {
                            <li>No classes in this semester.</li>
                        }
                    </ul>
                } @else {
                    <table
                        mat-table
                        multiTemplateDataRows
                        [dataSource]="dataSource"
                        matSort
                    >
                        <ng-container matColumnDef="expand">
                            <th
                                mat-header-cell
                                *matHeaderCellDef
                                style="width: 48px"
                            ></th>
                            <td mat-cell *matCellDef="let row">
                                <mat-icon class="expand-icon">{{
                                    expandedClassId() === row.id
                                        ? 'expand_less'
                                        : 'expand_more'
                                }}</mat-icon>
                            </td>
                        </ng-container>
                        <ng-container matColumnDef="title">
                            <th
                                mat-header-cell
                                *matHeaderCellDef
                                mat-sort-header
                                style="width: 25%"
                            >
                                Name
                            </th>
                            <td mat-cell *matCellDef="let row">
                                {{ row.title }}
                            </td>
                        </ng-container>
                        <ng-container matColumnDef="enrolledCount">
                            <th
                                mat-header-cell
                                *matHeaderCellDef
                                mat-sort-header
                                style="width: 15%"
                            >
                                # Enrolled Students
                            </th>
                            <td mat-cell *matCellDef="let row">
                                {{ row.enrolledCount }}
                            </td>
                        </ng-container>
                        <ng-container matColumnDef="start">
                            <th
                                mat-header-cell
                                *matHeaderCellDef
                                mat-sort-header
                                style="width: 15%"
                            >
                                Start
                            </th>
                            <td mat-cell *matCellDef="let row">
                                {{ row.start }}
                            </td>
                        </ng-container>
                        <ng-container matColumnDef="end">
                            <th
                                mat-header-cell
                                *matHeaderCellDef
                                mat-sort-header
                                style="width: 15%"
                            >
                                End
                            </th>
                            <td mat-cell *matCellDef="let row">
                                {{ row.end }}
                            </td>
                        </ng-container>
                        <ng-container matColumnDef="forms">
                            <th
                                mat-header-cell
                                *matHeaderCellDef
                                style="width: 15%"
                            ></th>
                            <td mat-cell *matCellDef="let row">
                                <button
                                    mat-flat-button
                                    color="primary"
                                    class="sol-button"
                                    [id]="row.id + 'downloadBtn'"
                                    (click)="
                                        downloadClick.emit(row.id);
                                        $event.stopPropagation()
                                    "
                                >
                                    <mat-icon>open_in_new</mat-icon>
                                    View Forms
                                </button>
                            </td>
                        </ng-container>
                        <ng-container matColumnDef="emails">
                            <th
                                mat-header-cell
                                *matHeaderCellDef
                                style="width: 15%"
                            ></th>
                            <td mat-cell *matCellDef="let row">
                                <button
                                    mat-flat-button
                                    color="primary"
                                    class="sol-button"
                                    [id]="row.id + 'emailsBtn'"
                                    [disabled]="
                                        classIdOfEmailsBeingCopied() === row.id
                                    "
                                    (click)="
                                        copyEmailsClick.emit(row);
                                        $event.stopPropagation()
                                    "
                                >
                                    @if (
                                        classIdOfEmailsBeingCopied() === row.id
                                    ) {
                                        <mat-progress-spinner
                                            mode="indeterminate"
                                            diameter="16"
                                        ></mat-progress-spinner>
                                    } @else {
                                        <mat-icon>open_in_new</mat-icon>
                                    }
                                    View Emails
                                </button>
                            </td>
                        </ng-container>
                        <ng-container matColumnDef="detail">
                            <td
                                mat-cell
                                *matCellDef="let row"
                                [attr.colspan]="displayedColumns.length"
                                class="detail-cell"
                            >
                                @if (expandedClassId() === row.id) {
                                    <div class="detail-content">
                                        <ng-container
                                            [ngTemplateOutlet]="roster"
                                        />
                                    </div>
                                }
                            </td>
                        </ng-container>
                        <tr
                            mat-header-row
                            *matHeaderRowDef="displayedColumns"
                        ></tr>
                        <tr
                            mat-row
                            *matRowDef="let row; columns: displayedColumns"
                            class="class-row"
                            (click)="rowToggle.emit(row.id)"
                        ></tr>
                        <tr
                            mat-row
                            *matRowDef="let row; columns: ['detail']"
                            class="detail-row"
                        ></tr>
                    </table>
                }
            </div>
        }
        <ng-template #roster>
            @if (rosterLoading()) {
                <div class="roster-message" role="status">
                    <mat-progress-spinner
                        mode="indeterminate"
                        diameter="28"
                    ></mat-progress-spinner>
                </div>
            } @else if (expandedRoster(); as students) {
                <div class="roster">
                    @for (student of students; track student.id) {
                        <sol-roster-student [student]="student" />
                    } @empty {
                        <p class="roster-message">No enrolled students.</p>
                    }
                </div>
            }
        </ng-template>`,
    styles: [
        `
            td .mdc-button {
                white-space: nowrap;
            }
            .class-row {
                cursor: pointer;
            }
            .expand-icon {
                color: var(--sol-on-surface-variant, #666);
            }
            .detail-row {
                height: 0;
            }
            .detail-cell {
                padding: 0 !important;
                border-bottom-width: 0;
            }
            .detail-content {
                padding: 8px 16px 16px 56px;
                background: var(--sol-surface-variant, #f5f5f5);
            }
            .roster-message {
                padding: 12px;
            }
            .roster {
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            ul {
                display: flex;
                flex-direction: column;
                gap: 10px;
                margin: 0;
                padding: 0;
                list-style: none;
                font-size: 16px;
            }
            .class-toggle {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                width: 100%;
                min-height: 64px;
                padding: 12px 14px;
                border: 1px solid #d5dfd0;
                border-radius: 14px;
                background: #fff;
                color: inherit;
                font: inherit;
                text-align: left;
                cursor: pointer;
            }
            .class-toggle[aria-expanded='true'] {
                background: #dcebd5;
            }
            .class-toggle:focus-visible {
                outline: 3px solid #f6c445;
            }
            .about {
                display: block;
                color: #4b5a45;
                font-size: 15px;
            }
            .class-actions {
                --mat-button-outlined-container-height: 44px;
                display: flex;
                gap: 10px;
                margin: 10px 0;
            }
            .class-actions button {
                flex: 1;
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatButtonModule,
        MatIconModule,
        MatTableModule,
        MatSortModule,
        MatProgressSpinnerModule,
        MatFormFieldModule,
        MatSelectModule,
        ClassPrintoutsLoadingComponent,
        FormsModule,
        NgTemplateOutlet,
        RosterStudentComponent,
    ],
})
export class ClassPrintoutsViewComponent {
    readonly rows = input.required<Array<ClassPrintoutRow> | undefined>();
    readonly classIdOfEmailsBeingCopied = input.required<string | undefined>();
    readonly semesters = input.required<
        Array<{ id: string; name: string }> | undefined
    >();
    readonly selectedSemester = input.required<string | undefined>();
    readonly expandedClassId = input<string | undefined>(undefined);
    readonly expandedRoster = input<Array<RosterStudent> | undefined>(
        undefined
    );
    readonly rosterLoading = input<boolean>(false);

    readonly copyEmailsClick = output<ClassPrintoutRow>();
    readonly downloadClick = output<string>();
    readonly selectedSemesterChange = output<string>();
    readonly rowToggle = output<string>();

    readonly displayedColumns: ReadonlyArray<string> = [
        'expand',
        'title',
        'enrolledCount',
        'start',
        'end',
        'forms',
        'emails',
    ];

    readonly dataSource = new MatTableDataSource<ClassPrintoutRow>([]);
    protected readonly isPhone = toSignal(
        inject(BreakpointObserver)
            .observe('(max-width: 699px)')
            .pipe(map(({ matches }) => matches)),
        { initialValue: false }
    );

    private readonly sort = viewChild(MatSort);

    constructor() {
        effect(() => {
            const currentRows = this.rows();
            this.dataSource.data = currentRows ?? [];
        });
        effect(() => {
            const sort = this.sort();
            if (sort) {
                this.dataSource.sort = sort;
            }
        });
    }
}
