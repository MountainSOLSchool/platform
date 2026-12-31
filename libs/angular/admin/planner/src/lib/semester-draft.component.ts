import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { requestOrThrow } from '@sol/angular/request';
import { unitTitle } from '@sol/angular/units';
import {
    changeDrafts,
    type DraftChange,
    type DraftClass,
    type PlannedClass,
    plannedUnits,
    type SemesterDraft,
} from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    type AskTeachersResponse,
    LONGEST_DRAFT_TEXT,
    type MakeDraftClassesRequest,
    type MakeDraftClassesResponse,
    MOST_DRAFTS,
    type SemesterDraftsRequest,
    type SemesterDraftsResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, map, switchMap } from 'rxjs';
import { repliesTo, semesterName } from './ask-teachers';
import { DraftClassComponent } from './draft-class.component';
import {
    type ClassToMake,
    MakeClassesComponent,
} from './make-classes.component';
import { PlannerLoader } from './planner-loader';
import {
    PlanningTableComponent,
    type PossibleClass,
} from './planning-table.component';
import {
    blankClass,
    classDetails,
    classTitle,
    giveBackText,
    graduateCount,
    type Helped,
    isClose,
    journeys,
    list,
    needsAfter,
    nextDraftName,
    startingClasses,
    suggestUnits,
    teacherSays,
    unitsBefore,
    unitsIn,
    whoNeeds,
    withTeacher,
} from './semester-draft';

const FIRST_FEW = 8;

type Semesters = SemesterDraftsResponse['semesters'];

/** Where a couple of admins decide, usually with others in the room, which classes a semester will have. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-semester-draft',
    imports: [
        DraftClassComponent,
        MakeClassesComponent,
        MatButton,
        MatButtonToggle,
        MatButtonToggleGroup,
        MatFormField,
        MatInput,
        MatLabel,
        MatProgressSpinner,
        MatSlideToggle,
        PlanningTableComponent,
    ],
    templateUrl: './semester-draft.component.html',
    styleUrl: './semester-draft.component.css',
})
export class SemesterDraftComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly planner = inject(PlannerLoader);

    protected readonly page = rxResource({
        stream: () =>
            this.planner
                .load()
                .pipe(
                    switchMap((loaded) =>
                        this.requestDrafts(
                            loaded.semesters.map(({ id }) => id)
                        ).pipe(map((drafts) => ({ ...loaded, drafts })))
                    )
                ),
    });

    protected readonly semesters = computed(() =>
        this.page.hasValue() ? this.page.value().semesters : []
    );
    protected readonly semesterId = linkedSignal<string | undefined>(
        () => this.semesters()[0]?.id
    );
    protected readonly semester = computed(() =>
        semesterName(this.semesterId() ?? '')
    );
    /** The semesters between now and the one being planned. */
    private readonly before = computed(() => {
        const ids = this.semesters().map(({ id }) => id);
        return ids.slice(0, ids.indexOf(this.semesterId() ?? ''));
    });
    protected readonly beforeNames = computed(() =>
        list(this.before().map(semesterName))
    );
    /** Further ahead, more can change. */
    protected readonly might = computed(() =>
        this.before().length ? 'might' : 'could'
    );

    protected readonly ask = rxResource({
        params: () => this.semesterId(),
        stream: ({ params: semesterId }) =>
            this.request<AskTeachersResponse>('askTeachers', { semesterId }),
    });
    protected readonly teachers = computed(() =>
        this.ask.hasValue() ? this.ask.value().teachers : []
    );

    /** What the server has. */
    private readonly saved = linkedSignal<Semesters>(() =>
        this.page.hasValue() ? this.page.value().drafts : {}
    );
    /** What's on screen, which is ahead of it while changes are saving. */
    private readonly shown = linkedSignal<Semesters>(() =>
        this.page.hasValue() ? this.page.value().drafts : {}
    );
    /** One at a time, so quick presses can't arrive out of order. */
    private saving = Promise.resolve();
    private waiting = 0;
    protected readonly problem = signal('');

    protected readonly drafts = computed(
        () => this.shown()[this.semesterId() ?? '']?.drafts ?? []
    );
    private readonly pickedId = computed(
        () => this.shown()[this.semesterId() ?? '']?.pickedId
    );
    /** The one staff opened. Until then, the one they're going with. */
    private readonly openedId = linkedSignal<
        string | undefined,
        string | undefined
    >({ source: this.semesterId, computation: () => undefined });
    protected readonly draft = computed<SemesterDraft | undefined>(() => {
        const drafts = this.drafts();
        const find = (wanted: string | undefined) =>
            drafts.find(({ id }) => id === wanted);
        return find(this.openedId()) ?? find(this.pickedId()) ?? drafts[0];
    });
    private readonly draftId = computed(() => this.draft()?.id);
    protected readonly tabs = computed(() =>
        this.drafts().map(({ id, name }) => ({
            id,
            name: id === this.pickedId() ? `${name} (our pick)` : name,
        }))
    );
    protected readonly isPicked = computed(
        () => !!this.draft() && this.draft()?.id === this.pickedId()
    );
    protected readonly isFull = computed(
        () => this.drafts().length >= MOST_DRAFTS
    );
    protected readonly asking = linkedSignal<
        string | undefined,
        'rename' | 'delete' | undefined
    >({ source: this.draftId, computation: () => undefined });
    protected readonly longestName = LONGEST_DRAFT_TEXT;

    protected readonly view = signal<'classes' | 'table'>('classes');

    /** Off for a screen other people can see. */
    protected readonly showsNames = signal(true);
    protected readonly showsAll = linkedSignal({
        source: this.semesterId,
        computation: () => false,
    });
    /** Classes whose forms are open. */
    protected readonly editing = linkedSignal<
        string | undefined,
        ReadonlySet<string>
    >({ source: this.draftId, computation: () => new Set() });

    /** Agreed, and not a real class yet. */
    protected readonly toMake = computed<Array<ClassToMake>>(() =>
        this.inDraft()
            .filter(
                ({ isAgreed, draftClass }) => isAgreed && !draftClass.madeId
            )
            .map(({ id, name, unitIds, draftClass }) => ({
                id,
                name,
                unitIds,
                details: classDetails(
                    draftClass,
                    this.teachers(),
                    this.units()
                ),
            }))
    );
    protected readonly notAgreed = computed(() =>
        list(
            this.inDraft()
                .filter(
                    ({ isAgreed, draftClass }) =>
                        !isAgreed && !draftClass.madeId
                )
                .map(({ name }) => name)
        )
    );
    protected readonly madeCount = computed(
        () =>
            this.classes().filter(({ draftClass }) => draftClass.madeId).length
    );
    protected readonly makeText = computed(() => {
        const say = (count: number, one: string, many: string) =>
            count ? `${count} ${count === 1 ? one : many}` : '';
        const made = say(
            this.inDraft().filter(({ draftClass }) => draftClass.madeId).length,
            'is a class now. Open it below to fill in the rest.',
            'are classes now. Open each one below to fill in the rest.'
        );
        const ready = say(
            this.toMake().length,
            'agreed class is ready to make.',
            'agreed classes are ready to make.'
        );
        return (
            [made, ready].filter(Boolean).join(' ') ||
            'Agree to the classes you want. Then you can make them from here.'
        );
    });
    /** While staff check the list of classes to make. */
    protected readonly isConfirming = linkedSignal<string | undefined, boolean>(
        { source: this.draftId, computation: () => false }
    );
    protected readonly isMaking = signal(false);

    private readonly units = computed(() =>
        this.page.hasValue() ? this.page.value().curriculum.units : {}
    );
    private readonly plannedIds = computed(() =>
        this.page.hasValue()
            ? plannedUnits(this.page.value().plan, this.semesterId() ?? '')
            : []
    );
    /** Every unfinished path, as it should stand when the semester starts. */
    protected readonly journeys = computed(() => {
        if (!this.page.hasValue()) return [];
        const { curriculum, students, plan } = this.page.value();
        return journeys(
            curriculum,
            students,
            unitsBefore(this.before(), this.shown(), plan)
        );
    });
    protected readonly taught = computed(() => {
        const draft = this.draft();
        return new Set(draft ? unitsIn(draft) : []);
    });

    protected readonly unitChoices = computed(() => {
        const all = this.journeys();
        return Object.values(this.units())
            .filter(({ isRepeatable }) => !isRepeatable)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(({ id, name }) => {
                const { close, others } = whoNeeds([id], all);
                const count = close.length + others.length;
                return {
                    id,
                    name: count ? `${name} (${count} need it)` : name,
                };
            });
    });

    private readonly classes = computed(() => {
        const units = this.units();
        return (this.draft()?.classes ?? []).map((draftClass) => ({
            ...draftClass,
            draftClass,
            name: classTitle(draftClass, units),
            units: list(
                draftClass.unitIds
                    .filter((id) => units[id])
                    .map((id) => unitTitle(units[id].name))
            ),
            says: teacherSays(draftClass, this.teachers(), units),
            ...this.describe(whoNeeds(draftClass.unitIds, this.journeys())),
        }));
    });
    protected readonly inDraft = computed(() =>
        this.classes().filter(({ isOut }) => !isOut)
    );
    protected readonly countText = computed(() => {
        const count = this.inDraft().length;
        const agreed = this.inDraft().filter(({ isAgreed }) => isAgreed).length;
        return `${count} ${count === 1 ? 'class' : 'classes'} in the draft, ${agreed} agreed`;
    });

    /** Classes that were taken out, then units nobody has made a class for. */
    protected readonly couldRun = computed(() => {
        const units = this.units();
        const all = this.journeys();
        const taught = this.taught();
        const now = graduateCount(all, taught);
        const out = this.classes()
            .filter(({ isOut }) => isOut)
            .map(
                ({
                    id,
                    name,
                    unitIds,
                    close,
                    others,
                    helps,
                    says,
                    draftClass,
                }) => ({
                    id,
                    name,
                    says: draftClass.madeId
                        ? `Already made into a class. ${says.text}`
                        : says.text,
                    close,
                    others,
                    helps,
                    more: this.moreText(
                        graduateCount(all, new Set([...taught, ...unitIds])) -
                            now
                    ),
                    add: () => this.changeClass(id, { isOut: false }),
                })
            );
        const suggested = suggestUnits({
            units,
            all,
            taught,
            skip: new Set(this.classes().flatMap(({ unitIds }) => unitIds)),
            plannedIds: this.plannedIds(),
        }).map(({ unitId, more, ...helped }) => ({
            id: unitId,
            name: unitTitle(units[unitId].name),
            says: repliesTo(unitId, this.teachers()),
            ...this.describe(helped),
            more: this.moreText(more),
            add: () => this.addClass([unitId]),
        }));
        return [...out, ...suggested];
    });
    protected readonly shownCouldRun = computed(() =>
        this.showsAll() ? this.couldRun() : this.couldRun().slice(0, FIRST_FEW)
    );

    /** What's in the draft, then what else could be. */
    protected readonly possible = computed<Array<PossibleClass>>(() => [
        ...this.inDraft().map(({ id, name, helps, says, draftClass }) => ({
            id,
            name,
            says: says.text,
            helps,
            more: '',
            isIn: true,
            toggle: () => this.takeOut(id, draftClass),
        })),
        ...this.couldRun().map(({ id, name, says, helps, more, add }) => ({
            id,
            name,
            says,
            helps,
            more,
            isIn: false,
            toggle: add,
        })),
    ]);

    protected readonly graduates = computed(() => {
        const done = this.journeys().filter(
            (journey) => !needsAfter(journey, this.taught()).length
        );
        const count = graduateCount(this.journeys(), this.taught());
        const paths = [...new Set(done.map(({ path }) => path))];
        return {
            title: `${count} ${count === 1 ? 'student' : 'students'} ${this.might()} graduate`,
            rows: this.showsNames()
                ? done.map(({ name, path, giveBacks }) => ({
                      name,
                      path,
                      giveBacks:
                          giveBacks && `Still needs ${giveBackText(giveBacks)}`,
                  }))
                : paths.map((path) => {
                      const onPath = done.filter((one) => one.path === path);
                      const waiting = onPath.filter(
                          ({ giveBacks }) => giveBacks
                      ).length;
                      return {
                          name: `${onPath.length}`,
                          path,
                          giveBacks:
                              waiting &&
                              `${waiting} still ${waiting === 1 ? 'needs' : 'need'} a give-back`,
                      };
                  }),
        };
    });
    protected readonly almost = computed(() =>
        this.journeys()
            .filter(isClose)
            .map((journey) => ({
                journey,
                left: needsAfter(journey, this.taught()),
            }))
            .filter(({ left }) => left.length)
            .sort((a, b) => a.left.length - b.left.length)
            .map(({ journey: { name, path, giveBacks }, left }) => ({
                name: this.showsNames() ? name : 'Student',
                path,
                needs: list([
                    ...left.map(({ title }) => title),
                    ...(giveBacks ? [giveBackText(giveBacks)] : []),
                ]),
            }))
    );
    protected readonly leftOut = computed(() =>
        list(
            this.plannedIds()
                .filter(
                    (id) =>
                        this.units()[id] &&
                        !this.units()[id].isRepeatable &&
                        !this.taught().has(id)
                )
                .map((id) => unitTitle(this.units()[id].name))
        )
    );

    protected reload(): void {
        if (this.page.error()) this.page.reload();
        if (this.ask.error()) this.ask.reload();
    }

    protected pickSemester(semesterId: string): void {
        this.problem.set('');
        this.semesterId.set(semesterId);
    }

    protected open(draftId: string): void {
        this.problem.set('');
        this.openedId.set(draftId);
    }

    protected startDraft(): void {
        this.addDraft(
            nextDraftName(this.drafts()),
            startingClasses(this.plannedIds(), this.units(), this.teachers())
        );
    }

    protected copyDraft({ name, classes }: SemesterDraft): void {
        const names = new Set(this.drafts().map(({ name }) => name));
        const copy = `${name} copy`.slice(0, LONGEST_DRAFT_TEXT);
        this.addDraft(
            names.has(copy) ? nextDraftName(this.drafts()) : copy,
            classes
        );
    }

    protected rename({ id }: SemesterDraft, field: HTMLInputElement): void {
        const name = field.value.trim();
        if (name) this.change({ type: 'rename', draftId: id, name });
        this.asking.set(undefined);
    }

    protected pick(draftId: string, isPicked: boolean): void {
        this.change({ type: 'pick', draftId, isPicked });
    }

    protected deleteDraft(draftId: string): void {
        this.change({ type: 'delete', draftId });
    }

    protected edit(classId: string, isEditing: boolean): void {
        this.editing.update((editing) => {
            const next = new Set(editing);
            if (isEditing) next.add(classId);
            else next.delete(classId);
            return next;
        });
    }

    protected addClass(unitIds: ReadonlyArray<string>): void {
        const draftId = this.draftId();
        if (!draftId) return;
        const id = crypto.randomUUID();
        const added = withTeacher(
            blankClass(unitIds),
            this.teachers(),
            this.inDraft()
        );
        this.change({ type: 'addClass', draftId, added: { ...added, id } });
        if (!unitIds.length) this.edit(id, true);
    }

    protected changeClass(classId: string, to: Partial<DraftClass>): void {
        const draftId = this.draftId();
        if (draftId) {
            this.change({ type: 'changeClass', draftId, classId, to });
        }
    }

    protected takeOut(classId: string, { title, unitIds }: DraftClass): void {
        const draftId = this.draftId();
        if (!draftId) return;
        this.edit(classId, false);
        // Nothing to keep.
        if (!title && !unitIds.length) {
            this.change({ type: 'removeClass', draftId, classId });
        } else {
            this.changeClass(classId, { isOut: true });
        }
    }

    private addDraft(
        name: string,
        classes: ReadonlyArray<DraftClass | PlannedClass>
    ): void {
        const id = crypto.randomUUID();
        this.change({
            type: 'add',
            draft: {
                id,
                name,
                classes: classes.map((one) => ({
                    ...one,
                    id: crypto.randomUUID(),
                })),
            },
        });
        this.openedId.set(id);
    }

    private change(change: DraftChange): void {
        const semesterId = this.semesterId();
        if (!semesterId) return;
        this.problem.set('');
        this.shown.update((shown) => ({
            ...shown,
            [semesterId]:
                changeDrafts(shown[semesterId], change) ?? shown[semesterId],
        }));
        this.queue(
            () => this.sendDrafts({ semesterId, ...change }),
            "That didn't save. This is the draft as it was last saved. Try again."
        );
    }

    protected async makeClasses(
        draftId: string,
        classes: MakeDraftClassesRequest['classes']
    ): Promise<void> {
        const semesterId = this.semesterId();
        if (!semesterId || this.isMaking()) return;
        this.problem.set('');
        this.isMaking.set(true);
        const request: MakeDraftClassesRequest = {
            semesterId,
            draftId,
            classes,
        };
        // After any change still saving, so the classes match what's on screen.
        await this.queue(async () => {
            const { semester } = await firstValueFrom(
                this.request<MakeDraftClassesResponse>(
                    'makeDraftClasses',
                    request
                )
            );
            return { ...this.saved(), [semesterId]: semester };
        }, "We couldn't tell if that worked. This is the draft as it was last saved, and any class that was made says so. Try again for the rest.");
        this.isMaking.set(false);
        this.isConfirming.set(false);
    }

    private queue(
        send: () => Promise<Semesters>,
        problem: string
    ): Promise<void> {
        this.waiting++;
        this.saving = this.saving.then(() => this.save(send, problem));
        return this.saving;
    }

    private sendDrafts(
        change?: SemesterDraftsRequest['change']
    ): Promise<Semesters> {
        return firstValueFrom(
            this.requestDrafts(
                this.semesters().map(({ id }) => id),
                change
            )
        );
    }

    private async save(
        send: () => Promise<Semesters>,
        problem: string
    ): Promise<void> {
        try {
            this.saved.set(await send());
        } catch {
            this.problem.set(problem);
            // Someone else may have deleted what this changed.
            await this.sendDrafts().then(
                (latest) => this.saved.set(latest),
                () => undefined
            );
        }
        if (!--this.waiting) this.shown.set(this.saved());
    }

    private describe({ close, others }: Helped) {
        const more = close.length ? 'more ' : '';
        const count = others.length;
        const people = (n: number) => (n === 1 ? 'student' : 'students');
        const all = close.length + count;
        return {
            helps: all
                ? `Helps ${all} ${people(all)}`
                : 'No student is waiting for this',
            close: !close.length
                ? ''
                : this.showsNames()
                  ? close.join(', ')
                  : `${close.length} ${people(close.length)}`,
            others: !count
                ? close.length
                    ? ''
                    : 'No student is waiting for this'
                : `${count} ${more}${people(count)} ${count === 1 ? 'needs' : 'need'} it`,
        };
    }

    private moreText(count: number): string {
        return count > 0 ? `${count} more ${this.might()} graduate` : '';
    }

    private requestDrafts(
        semesterIds: Array<string>,
        change?: SemesterDraftsRequest['change']
    ) {
        const request: SemesterDraftsRequest = {
            semesterIds,
            ...(change && { change }),
        };
        return this.request<SemesterDraftsResponse>(
            'semesterDrafts',
            request
        ).pipe(map(({ semesters }) => semesters));
    }

    private request<T>(name: string, body?: unknown) {
        return requestOrThrow<T>(this.functions, name, body);
    }
}
