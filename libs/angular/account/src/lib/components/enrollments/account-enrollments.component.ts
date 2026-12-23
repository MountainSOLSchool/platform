import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { NewEnrollmentAccess } from '@sol/auth/user';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { MyEnrollmentsResponse } from '@sol/ts/firebase/api-types';
import { AccountLoadingComponent } from '../loading.component';
import { ChildClassesComponent } from './child-classes.component';
import { FamilyPaymentComponent } from './family-payment.component';

/** Who's in what comes first; what was paid is there when it's needed. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-account-enrollments',
    imports: [
        AccountLoadingComponent,
        ChildClassesComponent,
        FamilyPaymentComponent,
        MatButton,
        RouterLink,
    ],
    template: `
        <h1>Enrollments</h1>
        @if (enrollments.error()) {
            <div class="problem" role="alert">
                <p>
                    We couldn't load your enrollments. Check your connection and
                    try again.
                </p>
                <button mat-button type="button" (click)="enrollments.reload()">
                    Try again
                </button>
            </div>
        } @else if (enrollments.value(); as mine) {
            @for (child of mine.children; track child.id) {
                <sol-child-classes
                    [child]="child"
                    [canEnroll]="mine.canEnroll"
                    [isNewEnrollmentOpen]="isNewEnrollmentOpen()"
                />
            } @empty {
                <p class="notice">
                    Nobody is enrolled right now. Classes show up here once you
                    enroll.
                </p>
            }
            @if (mine.canEnroll) {
                <div class="actions">
                    <a mat-flat-button routerLink="/classes/enrollment"
                        >Enroll in classes</a
                    >
                </div>
            }
            @if (mine.payments.length > 0) {
                <h2>Payments</h2>
                @for (payment of mine.payments; track payment.id) {
                    <sol-family-payment [payment]="payment" />
                }
                <p class="muted">
                    To cancel a class or ask about a refund, email
                    <a href="mailto:info@mountainsol.org"
                        >info&#64;mountainsol.org</a
                    >.
                </p>
            }
        } @else {
            <sol-account-loading />
        }
    `,
    styleUrl: '../../account.css',
})
export class AccountEnrollmentsComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    protected readonly enrollments = rxResource({
        stream: () =>
            requestOrThrow<MyEnrollmentsResponse>(
                this.functions,
                'getMyEnrollments'
            ),
    });
    protected readonly isNewEnrollmentOpen = toSignal(
        inject(NewEnrollmentAccess).isOpen()
    );
}
