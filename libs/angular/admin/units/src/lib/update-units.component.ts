import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    linkedSignal,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatOption,
} from '@angular/material/autocomplete';
import { MatAnchor, MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSelect } from '@angular/material/select';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { schoolDay } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    FullUnitsAndPathsResponse,
    GetCompletedUnitsResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, forkJoin, map } from 'rxjs';
import { pastYear } from './close-to-finishing';
import {
    CloseToFinishingComponent,
    type CloseFilter,
} from './close-to-finishing.component';
import { GiveBacksComponent } from './give-backs.component';
import {
    describeChanges,
    setUnit,
    toProgress,
    toRequest,
    type Change,
    type GiveBack,
} from './progress';
import { MarkClassComponent } from './mark-class.component';
import { SuggestedUnitsComponent } from './suggested-units.component';
import { newestFirst } from './newest-first';
import { PastClassesLoader } from './past-classes-loader';
import { UnitsChecklistComponent } from './units-checklist.component';

interface Student {
    id: string;
    name: string;
}

interface SemesterClass {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    live: boolean;
    studentIds: Array<string>;
    unitIds: Array<string>;
    unitsToMark: number;
    unitsMarkedOn?: string;
}

type Choosing = 'all' | 'byClass' | 'close';
type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

/**
 * Staff record which units a student has completed. Saving replaces the whole
 * list, so nothing can be saved until the current one has loaded.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-update-units',
    imports: [
        CloseToFinishingComponent,
        GiveBacksComponent,
        MarkClassComponent,
        MatAnchor,
        MatAutocomplete,
        MatAutocompleteTrigger,
        MatButton,
        MatButtonToggle,
        MatButtonToggleGroup,
        MatFormField,
        MatInput,
        MatLabel,
        MatOption,
        MatProgressSpinner,
        MatSelect,
        MatTab,
        MatTabGroup,
        RouterLink,
        SuggestedUnitsComponent,
        UnitsChecklistComponent,
    ],
    host: { '(window:beforeunload)': 'warnBeforeClosing($event)' },
    templateUrl: './update-units.component.html',
    styleUrls: ['./save-bar.css', './update-units.component.css'],
})
export class UpdateUnitsComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly injector = inject(Injector);
    /** The dashboard opens a class that has ended. */
    private readonly opened = inject(ActivatedRoute).snapshot.queryParamMap;
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly back = viewChild<string, ElementRef<HTMLElement>>('back', {
        read: ElementRef,
    });

    protected readonly page = rxResource({
        stream: () =>
            forkJoin({
                curriculum:
                    this.request<FullUnitsAndPathsResponse>(
                        'fullUnitsAndPaths'
                    ),
                students: this.request<{
                    students: Array<{
                        id: string;
                        first_name?: string;
                        last_name?: string;
                    }>;
                }>('allStudents', {
                    fields: ['id', 'first_name', 'last_name'],
                }).pipe(map(({ students }) => toStudents(students))),
                semesters: this.request<{
                    semesters: Array<{
                        id: string;
                        name: string;
                        archived: boolean;
                    }>;
                    activeSemesterId?: string;
                }>('historicalSemesters').pipe(
                    map(({ semesters, activeSemesterId }) => ({
                        activeSemesterId,
                        semesters: semesters
                            .filter(({ archived }) => !archived)
                            .sort((a, b) => newestFirst(a.id, b.id)),
                    }))
                ),
            }).pipe(
                map(({ semesters, ...page }) => ({ ...page, ...semesters }))
            ),
    });

    protected readonly choosing = signal<Choosing>(
        this.opened.has('classId') ? 'byClass' : 'all'
    );
    protected readonly closeFilter = signal<CloseFilter>({
        within: 2,
        pathId: '',
        isEveryone: false,
    });
    protected readonly pastYear = computed(() =>
        this.page.hasValue()
            ? pastYear(
                  this.page.value().semesters,
                  this.page.value().activeSemesterId
              )
            : []
    );
    protected readonly semesterId = signal(
        this.opened.get('semesterId') ?? undefined
    );

    protected readonly classes = rxResource({
        params: () => this.semesterId(),
        stream: ({ params: semesterId }) =>
            this.request<{ classes: Array<SemesterClass> }>(
                'getClassesForAdmin',
                { semesterId }
            ).pipe(
                // One taken down after it was taught still needs marking.
                map(({ classes }) =>
                    classes.filter(
                        ({ live, studentIds }) => live || studentIds.length
                    )
                )
            ),
    });

    private readonly pickedClassId = linkedSignal<
        string | undefined,
        string | undefined
    >({
        source: this.semesterId,
        computation: (_, previous) =>
            previous ? undefined : (this.opened.get('classId') ?? undefined),
    });

    protected readonly classId = this.pickedClassId.asReadonly();

    protected readonly pickedClass = computed(() =>
        this.classes.hasValue()
            ? this.classes.value().find(({ id }) => id === this.classId())
            : undefined
    );

    protected readonly classToFinish = computed(
        () => {
            const semesterId = this.semesterId();
            const picked = this.pickedClass();
            const last = picked?.endDate || picked?.startDate;
            return semesterId &&
                picked?.unitsToMark &&
                last &&
                schoolDay(Date.parse(last)) <= schoolDay(Date.now())
                ? { semesterId, classId: picked.id }
                : undefined;
        },
        { equal: (a, b) => a?.classId === b?.classId }
    );

    protected readonly students = computed((): Array<Student> => {
        if (!this.page.hasValue()) return [];
        const { students } = this.page.value();
        if (this.choosing() !== 'byClass') return students;
        const inClass = this.pickedClass()?.studentIds ?? [];
        return students.filter(({ id }) => inClass.includes(id));
    });

    protected readonly student = signal<Student | undefined>(undefined);
    protected readonly search = linkedSignal(() => this.student()?.name ?? '');

    protected readonly matches = computed(() => {
        const search = this.search().trim().toLowerCase();
        return search === this.student()?.name.toLowerCase()
            ? this.students()
            : this.students().filter(({ name }) =>
                  name.toLowerCase().includes(search)
              );
    });

    protected readonly saved = rxResource({
        params: () => this.student()?.id,
        stream: ({ params: studentId }) =>
            this.request<GetCompletedUnitsResponse>('getCompletedUnits', {
                studentId,
            }).pipe(
                map((response) => ({
                    unitLinkId: response.unitLinkId,
                    progress: toProgress(response),
                }))
            ),
    });

    private readonly loader = inject(PastClassesLoader);
    private readonly hasPickedStudent = linkedSignal<
        Student | undefined,
        boolean
    >({
        source: this.student,
        computation: (student, previous) => !!student || !!previous?.value,
    });
    /** Goes up when a class is finished, as that changes what's suggested. */
    private readonly classesFinished = signal(0);
    /** For suggesting units. Loaded with the first student, then kept. */
    protected readonly pastClasses = rxResource({
        params: () =>
            this.hasPickedStudent() ? this.classesFinished() : undefined,
        stream: () => this.loader.load(),
    });

    protected readonly draft = linkedSignal(() =>
        this.saved.hasValue() ? this.saved.value().progress : undefined
    );

    protected readonly changes = computed(() => {
        const draft = this.draft();
        return draft && this.saved.hasValue() && this.page.hasValue()
            ? describeChanges(
                  this.saved.value().progress,
                  draft,
                  this.page.value().curriculum.units
              )
            : [];
    });

    private readonly markClass = viewChild(MarkClassComponent);
    private readonly suggestions = viewChild(SuggestedUnitsComponent);
    /** Saving the whole list at the same time could lose the answer. */
    protected readonly isAnswering = computed(
        () => !!this.suggestions()?.isSaving()
    );

    protected readonly hasStudentChanges = computed(
        () => this.changes().length > 0
    );
    readonly hasChanges = computed(
        () => this.hasStudentChanges() || !!this.markClass()?.hasChanges()
    );

    protected readonly saveState = signal<SaveState>('idle');
    protected readonly isSaving = computed(() => this.saveState() === 'saving');
    /** Changing the student would lose what's been checked off. */
    protected readonly isChoiceLocked = computed(
        () =>
            this.hasChanges() ||
            this.isSaving() ||
            this.isAnswering() ||
            !!this.markClass()?.isSaving()
    );

    protected readonly descriptions = computed(() => {
        if (!this.page.hasValue()) return [];
        const units = Object.values(this.page.value().curriculum.units);
        return [...new Set(units.map(({ category }) => category))]
            .filter(Boolean)
            .sort()
            .map((category) => ({
                category,
                units: units
                    .filter((unit) => unit.category === category)
                    .sort((a, b) => a.name.localeCompare(b.name)),
            }));
    });

    protected readonly changeLabels: Record<Change['kind'], string> = {
        added: 'Added:',
        removed: 'Removed:',
        changed: 'Moved:',
    };

    protected readonly nameOf = (student: Student | string | null): string =>
        typeof student === 'string' ? student : (student?.name ?? '');

    protected chooseFrom(choosing: Choosing): void {
        this.choosing.set(choosing);
        this.semesterId.set(undefined);
        this.pickStudent(undefined);
    }

    protected pickSemester(semesterId: string): void {
        this.semesterId.set(semesterId);
        this.pickStudent(undefined);
    }

    protected pickClass(classId: string): void {
        this.pickedClassId.set(classId);
        this.pickStudent(undefined);
    }

    protected setFinished(isFinished: boolean): void {
        this.classesFinished.update((count) => count + 1);
        this.classes.update((classes) =>
            classes?.map((c) =>
                c.id === this.classId()
                    ? {
                          ...c,
                          unitsMarkedOn: isFinished
                              ? schoolDay(Date.now())
                              : undefined,
                      }
                    : c
            )
        );
    }

    protected pickStudent(student: Student | undefined): void {
        this.student.set(student);
        this.search.set(student?.name ?? '');
        this.saveState.set('idle');
    }

    protected pickStudentById(studentId: string): void {
        this.pickStudent(this.students().find(({ id }) => id === studentId));
        // The list was scrolled, and the name that was tapped is gone.
        afterNextRender(
            () => {
                this.back()?.nativeElement.focus({ preventScroll: true });
                this.element.nativeElement.scrollIntoView();
            },
            { injector: this.injector }
        );
    }

    /** Typing doesn't pick anyone, so the box must never name someone else. */
    protected showPickedName(): void {
        this.search.set(this.student()?.name ?? '');
    }

    protected setUnit(unitId: string, isComplete: boolean): void {
        this.draft.update(
            (draft) => draft && setUnit(draft, unitId, isComplete)
        );
        this.saveState.set('idle');
    }

    /** An answered suggestion is already saved. Other changes stay as they are. */
    protected setLearned(unitId: string, isLearned: boolean): void {
        const draft = this.draft();
        if (!draft || !this.saved.hasValue()) return;
        const { unitLinkId, progress } = this.saved.value();
        this.saved.set({
            unitLinkId,
            progress: setUnit(progress, unitId, isLearned),
        });
        this.draft.set(setUnit(draft, unitId, isLearned));
    }

    protected setGiveBacks(giveBacks: ReadonlyArray<GiveBack>): void {
        this.draft.update((draft) => draft && { ...draft, giveBacks });
        this.saveState.set('idle');
    }

    protected undo(): void {
        if (this.saved.hasValue()) this.draft.set(this.saved.value().progress);
        this.saveState.set('idle');
    }

    protected async save(): Promise<void> {
        const student = this.student();
        const progress = this.draft();
        if (!student || !progress || !this.saved.hasValue()) return;
        const { unitLinkId } = this.saved.value();
        this.saveState.set('saving');
        try {
            await firstValueFrom(
                this.request(
                    'updateCompletedUnits',
                    toRequest(student.id, progress)
                )
            );
            this.saved.set({ unitLinkId, progress });
            this.saveState.set('saved');
        } catch {
            this.saveState.set('failed');
        }
    }

    protected warnBeforeClosing(event: BeforeUnloadEvent): void {
        if (this.hasChanges()) event.preventDefault();
    }

    private request<T>(name: string, body?: unknown) {
        return requestOrThrow<T>(this.functions, name, body);
    }
}

/** By name, numbering students who share one. */
function toStudents(
    students: Array<{ id: string; first_name?: string; last_name?: string }>
): Array<Student> {
    const seen = new Map<string, number>();
    return students
        .map(({ id, first_name = '', last_name = '' }) => ({
            id,
            name: `${first_name} ${last_name}`.trim() || 'No name',
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(({ id, name }) => {
            const count = (seen.get(name) ?? 0) + 1;
            seen.set(name, count);
            return { id, name: count > 1 ? `${name} (${count})` : name };
        });
}
