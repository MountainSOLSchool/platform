import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    linkedSignal,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { requestOrThrow } from '@sol/angular/request';
import { CurriculumLoader, pathTitle } from '@sol/angular/units';
import {
    changePlan,
    type SemesterClass,
    type SemesterClassGroup,
    type UnitPlan,
    type UnitPlanChange,
} from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    AllCompletedUnitsResponse,
    UnitPlanRequest,
    UnitPlanResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, forkJoin, map, switchMap } from 'rxjs';
import {
    buildPathMap,
    type Cell,
    CLOSE,
    currentSemester,
    toColumns,
    unitsTaught,
} from './two-year-map';

const PHONE = 600;

/** What each path has taught for two years, and what's planned for the next two. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-two-year-map',
    imports: [
        MatButton,
        MatButtonToggle,
        MatButtonToggleGroup,
        MatProgressSpinner,
    ],
    templateUrl: './two-year-map.component.html',
    styleUrl: './two-year-map.component.css',
})
export class TwoYearMapComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly curriculum = inject(CurriculumLoader).curriculum;

    protected readonly page = rxResource({
        stream: () =>
            this.request<{ activeSemesterId?: string }>(
                'historicalSemesters'
            ).pipe(
                map(({ activeSemesterId }) =>
                    toColumns(currentSemester(activeSemesterId, new Date()))
                ),
                switchMap((columns) => {
                    const now = columns.findIndex(({ when }) => when === 'now');
                    const pastYear = columns.slice(now - 3, now + 1);
                    return forkJoin({
                        curriculum: this.curriculum,
                        plan: this.request<UnitPlanResponse>('unitPlan').pipe(
                            map(({ plan }) => plan)
                        ),
                        taught: this.loadTaught(columns.map(({ id }) => id)),
                        students: this.loadStudents(
                            pastYear.map(({ id }) => id)
                        ),
                    }).pipe(map((loaded) => ({ ...loaded, columns })));
                })
            ),
    });

    protected readonly paths = computed(() => {
        if (!this.page.hasValue()) return [];
        const { paths } = this.page.value().curriculum;
        return [...paths]
            .sort(
                (a, b) =>
                    Number(b.name === 'Ranger') - Number(a.name === 'Ranger') ||
                    pathTitle(a.name).localeCompare(pathTitle(b.name))
            )
            .map(({ id, name }) => ({ id, title: pathTitle(name) }));
    });
    protected readonly pathId = linkedSignal(() => this.paths()[0]?.id);

    private readonly plan = linkedSignal<UnitPlan>(() =>
        this.page.hasValue() ? this.page.value().plan : {}
    );
    protected readonly problem = signal('');

    protected readonly map = computed(() => {
        const pathId = this.pathId();
        return this.page.hasValue() && pathId
            ? buildPathMap({
                  ...this.page.value(),
                  plan: this.plan(),
                  pathId,
              })
            : undefined;
    });

    protected readonly close = CLOSE;

    private readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');

    constructor() {
        // A phone fits a few semesters, so it opens at this one.
        afterRenderEffect(() => {
            const scroll = this.scroll()?.nativeElement;
            const now = scroll?.querySelector<HTMLElement>('th.now');
            const unit = scroll?.querySelector<HTMLElement>('th.unit');
            if (scroll && now && unit && scroll.clientWidth < PHONE) {
                scroll.scrollLeft = now.offsetLeft - unit.offsetWidth;
            }
        });
    }

    protected async toggle(
        unitId: string,
        { column, state }: Cell
    ): Promise<void> {
        const change: UnitPlanChange = {
            semesterId: column.id,
            unitId,
            isPlanned: state !== 'planned',
        };
        this.problem.set('');
        this.plan.update((plan) => changePlan(plan, change));
        try {
            const request: UnitPlanRequest = { change };
            await firstValueFrom(
                this.request<UnitPlanResponse>('unitPlan', request)
            );
        } catch {
            this.plan.update((plan) =>
                changePlan(plan, { ...change, isPlanned: !change.isPlanned })
            );
            this.problem.set(
                `That didn't save, so ${column.season} ${column.year} is back as it was. Try again.`
            );
        }
    }

    private loadTaught(semesterIds: Array<string>) {
        return this.request<
            Record<
                string,
                {
                    classes: Array<SemesterClass>;
                    groups: Array<SemesterClassGroup>;
                }
            >
        >('classesBySemester', semesterIds).pipe(
            map(
                (bySemester) =>
                    new Map(
                        Object.entries(bySemester).map(
                            ([id, { classes, groups }]) => [
                                id,
                                unitsTaught(
                                    [
                                        ...classes,
                                        ...groups.flatMap(
                                            ({ classes }) => classes
                                        ),
                                    ],
                                    Date.now()
                                ),
                            ]
                        )
                    )
            )
        );
    }

    /** What everyone with a class in these semesters has learned. */
    private loadStudents(semesterIds: Array<string>) {
        return forkJoin({
            all: this.request<AllCompletedUnitsResponse>('allCompletedUnits'),
            semesters: forkJoin(
                semesterIds.map((semesterId) =>
                    this.request<{
                        classes: Array<{ studentIds?: Array<string> }>;
                    }>('classes', { query: { semesterId } })
                )
            ),
        }).pipe(
            map(({ all, semesters }) => {
                const recent = new Set(
                    semesters.flatMap(({ classes }) =>
                        classes.flatMap(({ studentIds = [] }) => studentIds)
                    )
                );
                return all.students
                    .filter(({ studentId }) => recent.has(studentId))
                    .map(({ unitIds }) => new Set(unitIds));
            })
        );
    }

    private request<T>(name: string, body?: unknown) {
        return requestOrThrow<T>(this.functions, name, body);
    }
}
