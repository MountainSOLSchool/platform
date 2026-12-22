import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { SemesterEnrollment } from '@sol/classes/domain';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { AccountEnrollmentsApiService } from '../../services/account-enrollments-api.service';
import { EnrollmentComponent } from './enrollment.component';
import { EnrollmentSkeletonComponent } from './enrollment-skeleton.component';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { RequestedOperatorsUtility } from '@sol/angular/request';
import { NewEnrollmentAccess } from '@sol/auth/user';
import { map } from 'rxjs';

@Component({
    selector: 'sol-account-enrollments',
    template: `<h2>Enrollments</h2>
        @switch (enrollments.status()) {
            @case ('loading') {
                <sol-enrollment-skeleton />
            }
            @case ('idle') {
                <sol-enrollment-skeleton />
            }
            @case ('error') {
                <p>There was an error loading your enrollments.</p>
            }
            @default {
                @let enrollmentsValue = enrollments.value();
                @if (enrollmentsValue && enrollmentsValue.length > 0) {
                    @for (
                        enrollment of sortEnrollments(enrollmentsValue);
                        track enrollment
                    ) {
                        <div style="margin-top: 2rem">
                            <sol-enrollment-view
                                [enrollment]="enrollment"
                                [enrollableSemesterIds]="
                                    enrollableSemesterIds() ?? []
                                "
                                [isNewEnrollmentOpen]="isNewEnrollmentOpen()"
                            ></sol-enrollment-view>
                        </div>
                    }
                } @else {
                    <p>You have no enrollments.</p>
                }
            }
        }`,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [EnrollmentComponent, EnrollmentSkeletonComponent],
    standalone: true,
})
export class AccountEnrollmentsComponent {
    readonly #accountEnrollmentsApiService = inject(
        AccountEnrollmentsApiService
    );
    readonly #semesterListService = inject(ClassesSemesterListService);

    readonly enrollments = rxResource({
        stream: () => this.#accountEnrollmentsApiService.getAll(),
    });

    readonly enrollableSemesterIds = toSignal(
        this.#semesterListService.getEnrollableSemesters().pipe(
            RequestedOperatorsUtility.ignoreAllStatesButLoaded(),
            map((semesters) => semesters.map((s) => s.id))
        )
    );

    /** Unknown at first, so the button doesn't change under someone's finger. */
    readonly isNewEnrollmentOpen = toSignal(
        inject(NewEnrollmentAccess).isOpen()
    );

    public sortEnrollments(
        enrollments: Array<SemesterEnrollment>
    ): Array<SemesterEnrollment> {
        return enrollments.sort(
            (a, b) => b.timestamp._seconds - a.timestamp._seconds
        );
    }
}
