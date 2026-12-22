import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { requestOrThrow } from '@sol/angular/request';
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
    imports: [AccountLoadingComponent, MatButton],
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
                    <p>
                        <b>{{ student.completedUnitsCount }}</b>
                        {{
                            student.completedUnitsCount === 1 ? 'unit' : 'units'
                        }}
                        completed
                    </p>
                    <a
                        mat-stroked-button
                        target="_blank"
                        rel="noopener"
                        [href]="learningPath(student)"
                        [attr.aria-label]="
                            student.name + '’s learning path, opens a new tab'
                        "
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

    protected learningPath({ unitLinkId }: StudentSummary): string {
        return `https://students.mountainsol.org/units/student/${unitLinkId}`;
    }
}
