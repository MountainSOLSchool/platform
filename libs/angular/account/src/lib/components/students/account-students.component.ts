import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatAnchor, MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { StudentOakPreviewComponent } from '@sol/angular/units';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { map } from 'rxjs';
import { AccountLoadingComponent } from '../loading.component';

interface StudentSummary {
    id: string;
    name: string;
    unitLinkId: string;
    completedUnitsCount: number;
}

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-account-students',
    imports: [
        AccountLoadingComponent,
        MatAnchor,
        MatButton,
        RouterLink,
        StudentOakPreviewComponent,
    ],
    template: `
        <h1>Students</h1>
        @if (students.error()) {
            <div class="problem" role="alert">
                <p>
                    We couldn't load your students. Check your connection and
                    try again.
                </p>
                <button mat-button type="button" (click)="students.reload()">
                    Try again
                </button>
            </div>
        } @else if (students.value(); as students) {
            @for (student of students; track student.id) {
                <section class="card" [attr.aria-label]="student.name">
                    <h2>{{ student.name }}</h2>
                    @defer (on viewport) {
                        <sol-student-oak-preview
                            [linkId]="student.unitLinkId"
                            [fallback]="unitCount(student)"
                        />
                    } @error {
                        <p>
                            <b>{{ unitCount(student) }}</b>
                        </p>
                    } @placeholder {
                        <p>
                            <b>{{ unitCount(student) }}</b>
                        </p>
                    }
                    <a
                        mat-stroked-button
                        [routerLink]="[
                            '/students',
                            student.unitLinkId,
                            'units',
                        ]"
                        [attr.aria-label]="student.name + '’s learning path'"
                        >See learning path</a
                    >
                </section>
            } @empty {
                <p class="notice">
                    Your children show up here once you've enrolled them.
                </p>
            }
        } @else {
            <sol-account-loading />
        }
    `,
    styleUrl: '../../account.css',
})
export class AccountStudentsComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    protected readonly students = rxResource({
        stream: () =>
            requestOrThrow<{ students: Array<StudentSummary> }>(
                this.functions,
                'myEnrolledStudents'
            ).pipe(map(({ students }) => students)),
    });

    protected unitCount({
        completedUnitsCount: count,
    }: StudentSummary): string {
        return `${count} ${count === 1 ? 'unit' : 'units'} learned`;
    }
}
