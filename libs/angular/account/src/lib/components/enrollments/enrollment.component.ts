import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
} from '@angular/core';

import { SemesterEnrollment } from '@sol/classes/domain';
import { ClassSummaryTableComponent } from '@sol/classes/enrollment';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'sol-enrollment-view',
    template: `@let enrollmentValue = enrollment();
        <mat-card>
            <mat-card-header>
                <mat-card-title>{{
                    enrollmentValue.studentName
                }}</mat-card-title>
            </mat-card-header>
            <mat-card-content>
                @if (enrollmentValue.enrollmentType === 'addendum') {
                    <p
                        style="color: #1565c0; font-weight: 500; margin-bottom: 0.5rem;"
                    >
                        Addendum to existing enrollment
                    </p>
                }
                <p>
                    <b>{{
                        enrollmentValue.enrollmentType === 'addendum'
                            ? 'Amount charged:'
                            : 'Final cost:'
                    }}</b>
                    <br />{{ enrollmentValue.finalCost | currency }}
                    {{
                        enrollmentValue.enrollmentType === 'addendum'
                            ? '(Additional charges only)'
                            : '(Includes additional options and discounts)'
                    }}
                </p>
                <p>
                    <b>Date:</b><br />
                    {{
                        enrollmentValue.timestamp._seconds * 1000
                            | date: 'short'
                    }}
                </p>
                @if (enrollmentValue.check; as check) {
                    <p>
                        <b>Check:</b>
                        @if (check.receivedOn) {
                            received {{ check.receivedOn | date }}
                        } @else {
                            due by {{ check.dueOn | date }}. We haven't received
                            it yet.
                        }
                    </p>
                } @else {
                    <p>
                        <b>Transaction ID:</b>
                        {{
                            enrollmentValue.transactionId === ''
                                ? 'Paid by Check'
                                : enrollmentValue.transactionId
                        }}
                    </p>
                }
                <p>
                    <b>{{
                        enrollmentValue.enrollmentType === 'addendum'
                            ? 'Changes:'
                            : 'Classes:'
                    }}</b>
                </p>
                <sol-class-summary-table
                    [classes]="
                        assertHasClasses(enrollmentValue)
                            ? enrollmentValue.classes
                            : []
                    "
                    [additionalOptionIdsByClassId]="
                        enrollmentValue.additionalOptionIdsByClassId ?? {}
                    "
                ></sol-class-summary-table>
                @if (
                    canAddToEnrollment() && isNewEnrollmentOpen() !== undefined
                ) {
                    @let addendum =
                        ['/classes/enrollment/addendum', enrollmentValue.id];
                    <div style="margin-top: 1rem;">
                        @if (isNewEnrollmentOpen()) {
                            <a
                                mat-raised-button
                                color="primary"
                                [routerLink]="[
                                    '/enroll/add',
                                    enrollmentValue.studentId,
                                ]"
                            >
                                <mat-icon>add</mat-icon>
                                Add a Class
                            </a>
                            <a mat-button [routerLink]="addendum">
                                Add Extras to These Classes
                            </a>
                        } @else {
                            <a
                                mat-raised-button
                                color="primary"
                                [routerLink]="addendum"
                            >
                                <mat-icon>add</mat-icon>
                                Add to Enrollment
                            </a>
                        }
                    </div>
                }
            </mat-card-content>
        </mat-card>`,
    imports: [
        ClassSummaryTableComponent,
        CurrencyPipe,
        MatCardModule,
        DatePipe,
        MatButtonModule,
        MatIconModule,
        RouterLink,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnrollmentComponent {
    readonly enrollment = input.required<SemesterEnrollment>();
    readonly enrollableSemesterIds = input<Array<string>>([]);
    /** Undefined until we know, which hides the ways to add something. */
    readonly isNewEnrollmentOpen = input<boolean>();

    readonly canAddToEnrollment = computed(() => {
        const enrollment = this.enrollment();
        if (enrollment.enrollmentType === 'addendum') return false;
        const enrollableIds = this.enrollableSemesterIds();
        if (enrollableIds.length === 0) return false;
        if ('classes' in enrollment) {
            return enrollment.classes.some((c) =>
                enrollableIds.includes(c.semesterId)
            );
        }
        return false;
    });

    assertHasClasses(
        enrollment: SemesterEnrollment
    ): enrollment is SemesterEnrollment & {
        classes: Array<{ id: string; semesterId: string }>;
    } {
        return 'classes' in enrollment;
    }
}
