import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { ActivatedRoute } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    FullUnitsAndPathsResponse,
    GetStudentCompletedUnitsRequest,
    GetStudentCompletedUnitsResponse,
} from '@sol/ts/firebase/api-types';
import { forkJoin, map } from 'rxjs';
import { buildStudentUnitTree } from '../utilities/student-unit-tree';
import { UnitDetailsPanelComponent } from './unit-details-panel.component';
import {
    type SelectedUnit,
    UnitTreeChartComponent,
} from './unit-tree-chart.component';

/**
 * A student's progress through the paths, as a tree. Families open it from a
 * private link without signing in, so it shows only a first name and units.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatButton,
        MatProgressSpinner,
        UnitTreeChartComponent,
        UnitDetailsPanelComponent,
    ],
    styles: [
        `
            :host {
                display: block;
                padding: 1rem;
            }
            h1 {
                margin: 0 0 1rem;
                font-size: 1.75rem;
            }
            .spinner {
                margin: 2rem auto;
            }
            @media (min-width: 768px) {
                .panel-open {
                    margin-right: 440px;
                }
            }
        `,
    ],
    template: `
        @if (progress.error()) {
            <div role="alert">
                <p>
                    We couldn't open this learning path. Check the link and your
                    connection, then try again.
                </p>
                <button mat-button type="button" (click)="progress.reload()">
                    Try again
                </button>
            </div>
        } @else if (progress.value(); as progress) {
            <div [class.panel-open]="!!selectedUnit()">
                <h1>{{ progress.studentName }}'s Units</h1>
                <sol-unit-tree-chart
                    [tree]="tree()!"
                    (unitSelect)="selectedUnit.set($event)"
                />
            </div>
            @if (selectedUnit(); as unit) {
                <sol-unit-details-panel [unit]="unit" />
            }
        } @else {
            <mat-spinner class="spinner" diameter="48" aria-label="Loading" />
        }
    `,
})
export class StudentUnitsPageComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    private readonly linkId = toSignal(
        inject(ActivatedRoute).paramMap.pipe(
            map((params) => params.get('linkId') ?? '')
        ),
        { requireSync: true }
    );

    protected readonly progress = rxResource({
        params: () => this.linkId(),
        stream: ({ params: linkId }) => {
            const request: GetStudentCompletedUnitsRequest = {
                studentId: linkId,
            };
            return forkJoin({
                completed: requestOrThrow<GetStudentCompletedUnitsResponse>(
                    this.functions,
                    'getStudentCompletedUnits',
                    request
                ),
                curriculum: requestOrThrow<FullUnitsAndPathsResponse>(
                    this.functions,
                    'fullUnitsAndPaths'
                ),
            }).pipe(
                map(({ completed: { student }, curriculum }) => ({
                    studentName: student.name,
                    completedUnitIds: student.completed_units ?? [],
                    ...curriculum,
                }))
            );
        },
    });

    protected readonly tree = computed(() =>
        this.progress.hasValue()
            ? buildStudentUnitTree(this.progress.value())
            : undefined
    );

    protected readonly selectedUnit = linkedSignal<
        string,
        SelectedUnit | undefined
    >({ source: this.linkId, computation: () => undefined });
}
