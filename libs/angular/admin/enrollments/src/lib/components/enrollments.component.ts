import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Dialog } from '@angular/cdk/dialog';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import {
    DataGridComponent,
    GridActionsDirective,
    GridCardDirective,
    GridCellDirective,
    RowNote,
    TotalChipsComponent,
} from '@sol/angular/data-grid';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import {
    RequestedOperatorsUtility,
    requestOrThrow,
} from '@sol/angular/request';
import { SemesterEnrollment } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    classOptions,
    columnsFor,
    describeCheck,
    EnrollmentRow,
    filterEnrollments,
    inSemester,
    toRows,
    totalCost,
    totalsByStanding,
} from '../utilities/enrollment-table';
import {
    ConfirmRevokeDialogComponent,
    ConfirmRevokeDialogData,
    ConfirmRevokeDialogResult,
} from './confirm-revoke-dialog.component';
import { explainRefusal } from './explain-refusal';

const checkStateOf = ({ check }: SemesterEnrollment) =>
    check && (check.receivedOn ? 'received' : 'owed');

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        CurrencyPipe,
        DataGridComponent,
        DatePipe,
        FormsModule,
        GridActionsDirective,
        GridCardDirective,
        GridCellDirective,
        MatButtonModule,
        MatFormFieldModule,
        MatInputModule,
        MatProgressBarModule,
        MatSelectModule,
        NgTemplateOutlet,
        TotalChipsComponent,
    ],
    templateUrl: './enrollments.component.html',
    styleUrl: './enrollments.component.scss',
})
export class EnrollmentsComponent {
    readonly #functions = inject(FirebaseFunctionsService);
    readonly #semesterList = inject(ClassesSemesterListService);
    readonly #dialog = inject(Dialog);
    readonly #api = inject(MountainSolApiService);

    readonly revoking = signal<string | null>(null);
    readonly revokeError = signal<string | null>(null);

    readonly resource = rxResource({
        stream: () =>
            requestOrThrow<Array<SemesterEnrollment>>(
                this.#functions,
                'adminEnrollments'
            ),
    });
    readonly #semesters = rxResource({
        stream: () =>
            this.#semesterList
                .getAllSemestersWithCurrentFirst(true)
                .pipe(RequestedOperatorsUtility.ignoreAllStatesButLoaded()),
    });

    readonly enrollments = computed(
        () => this.resource.hasValue() && toRows(this.resource.value())
    );
    readonly #all = computed(() => this.enrollments() || []);
    readonly columns = computed(() => columnsFor(this.#all()));

    readonly semesterId = signal('');
    readonly classIds = linkedSignal<string, Array<string>>({
        source: this.semesterId,
        computation: () => [],
    });
    readonly standings = signal<Array<string>>([]);
    readonly search = signal('');

    readonly semesterOptions = computed(() => {
        const used = new Set(
            this.#all().flatMap(({ enrolledClasses }) =>
                enrolledClasses.map(({ semesterId }) => semesterId)
            )
        );
        return this.#semesters.hasValue()
            ? this.#semesters.value().filter(({ id }) => used.has(id))
            : [];
    });
    readonly classOptions = computed(() =>
        classOptions(this.#all(), this.semesterId())
    );
    readonly totals = computed(() =>
        totalsByStanding(inSemester(this.#all(), this.semesterId()))
    );
    readonly rows = computed(() =>
        filterEnrollments(this.#all(), this.columns(), {
            semesterId: this.semesterId(),
            classIds: this.classIds(),
            standings: this.standings(),
            search: this.search(),
        })
    );
    readonly shownCost = computed(() => totalCost(this.rows()));

    readonly describeCheck = describeCheck;
    readonly enrollmentId = ({ id }: EnrollmentRow) => id;
    readonly rowNote = ({ status }: EnrollmentRow): RowNote | undefined =>
        status === 'revoked' ? { look: 'dimmed' } : undefined;

    async confirmRevoke(enrollment: EnrollmentRow) {
        const classes = 'classes' in enrollment ? enrollment.classes : [];

        const dialogRef = this.#dialog.open<
            ConfirmRevokeDialogResult | undefined,
            ConfirmRevokeDialogData
        >(ConfirmRevokeDialogComponent, {
            width: '450px',
            data: {
                enrollmentId: enrollment.id,
                studentName: enrollment.studentName,
                finalCost: enrollment.finalCost,
                paidWith: enrollment.paidWith,
                check: checkStateOf(enrollment),
                classes,
            },
        });

        const result = await firstValueFrom(dialogRef.closed);
        if (result) {
            this.revoking.set(enrollment.id);
            this.revokeError.set(null);
            try {
                const answer = await firstValueFrom(
                    this.#api.revokeEnrollment({
                        enrollmentId: enrollment.id,
                        classIdsToRevoke: result.classIdsToRevoke,
                        refundAmount: result.refundAmount,
                        ...(enrollment.check && {
                            isCheckReceived: !!enrollment.check.receivedOn,
                        }),
                        removesAccess: result.removesAccess,
                    })
                );
                if ('refused' in answer) {
                    this.revokeError.set(
                        explainRefusal(answer.refused, enrollment)
                    );
                } else {
                    this.resource.reload();
                }
            } catch {
                this.revokeError.set(
                    'Revocation failed. The refund may not have been processed — check Braintree before retrying.'
                );
            } finally {
                this.revoking.set(null);
            }
        }
    }
}
