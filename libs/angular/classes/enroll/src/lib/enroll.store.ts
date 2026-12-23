import {
    computed,
    effect,
    inject,
    Injectable,
    linkedSignal,
    signal,
    untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import {
    AdditionalInfoPanel,
    SemesterClass,
    SemesterClassGroup,
} from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { CheckDue } from '@sol/ts/firebase/api-types';
import { map, Observable, of, switchMap, timer } from 'rxjs';
import {
    allClasses,
    BasketRequest,
    ClassPick,
    keepAvailable,
    Picks,
    SemesterCatalog,
    toBasketRequest,
} from './basket';
import { readCodes, readPicks, writeCodes, writePicks } from './basket-storage';
import { requestOrThrow } from '@sol/angular/request';

export interface OpenSemester extends SemesterCatalog {
    additionalInfoPanel?: AdditionalInfoPanel;
}

export interface BasketCosts {
    discountAmounts: Array<{ code: string; amount: number }>;
    finalTotal: number;
    originalTotal: number;
}

/** What they just enrolled in, to show once. */
export interface Enrolled {
    total: number;
    email: string;
    children: Array<{ firstName: string; classes: Array<SemesterClass> }>;
    /** Still to be paid, by check. */
    check?: CheckDue;
}

/** State shared by every step of the new enrollment. Provided on its route. */
@Injectable()
export class EnrollStore {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly api = inject(MountainSolApiService);

    private readonly picksState = signal<Picks>(readPicks());
    readonly picks = this.picksState.asReadonly();
    readonly pickCount = computed(() => Object.keys(this.picks()).length);

    /** Kept through a reload, so the price never goes back up unnoticed. */
    private readonly codesState = signal<Array<string>>(readCodes());
    readonly codes = this.codesState.asReadonly();

    /** Only picking and paying, for a family we already know. */
    private readonly isAddingState = signal(false);
    readonly isAdding = this.isAddingState.asReadonly();
    private readonly enrolledState = signal<Enrolled | undefined>(undefined);
    readonly enrolled = this.enrolledState.asReadonly();

    readonly catalog = rxResource({ stream: () => this.loadCatalog() });
    readonly messages = rxResource({
        stream: () =>
            this.api
                .getEnrollmentMessages()
                .pipe(map(({ messages }) => messages)),
    });
    readonly semesters = computed<Array<OpenSemester>>(() =>
        this.catalog.hasValue() ? this.catalog.value() : []
    );
    private readonly discountResource = rxResource({
        stream: () =>
            this.api
                .getActiveMultiClassDiscount()
                .pipe(map(({ discount }) => discount)),
    });

    readonly pickedClasses = computed(() =>
        allClasses(this.semesters()).filter(({ id }) => id in this.picks())
    );

    /** The active multi-class discount, if there is one. */
    readonly multiClassDiscount = computed(() => {
        const discount = this.discountResource.hasValue()
            ? this.discountResource.value()
            : undefined;
        return discount && discount.minimum >= 1 ? discount : undefined;
    });

    private readonly basketRequest = computed(() => {
        const discount = this.multiClassDiscount();
        return toBasketRequest(this.picks(), discount ? [discount.code] : []);
    });

    private readonly costsResource = rxResource({
        // Compared by content: new objects with the same picks need no request.
        params: computed(() => this.basketRequest(), {
            equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
        }),
        stream: ({ params }) => this.loadCosts(params),
    });
    readonly isPricing = this.costsResource.isLoading;
    readonly pricingFailed = computed(
        () => this.costsResource.status() === 'error'
    );
    /** Holds the last total while a new one loads, so the bar doesn't blink. */
    readonly costs = linkedSignal<
        BasketCosts | undefined,
        BasketCosts | undefined
    >({
        source: () =>
            this.costsResource.hasValue()
                ? this.costsResource.value()
                : undefined,
        computation: (latest, previous) =>
            latest ?? (this.isPricing() ? previous?.value : undefined),
    }).asReadonly();

    constructor() {
        effect(() => writePicks(this.picks()));
        effect(() => writeCodes(this.codes()));
        effect(() => {
            const semesters = this.semesters();
            if (semesters.length > 0) {
                untracked(() =>
                    this.picksState.update((picks) =>
                        keepAvailable(picks, semesters)
                    )
                );
            }
        });
    }

    add(classes: Array<SemesterClass>): void {
        this.picksState.update((picks) => ({
            ...picks,
            ...Object.fromEntries(
                classes.map(({ id, semesterId }) => [
                    id,
                    picks[id] ?? { semesterId, optionIds: [] },
                ])
            ),
        }));
    }

    remove(classes: Array<SemesterClass>): void {
        const ids = classes.map(({ id }) => id);
        this.picksState.update((picks) =>
            Object.fromEntries(
                Object.entries(picks).filter(([id]) => !ids.includes(id))
            )
        );
    }

    startAdding(): void {
        this.isAddingState.set(true);
    }

    /** Empties the basket: these classes are theirs now. */
    finish(enrolled: Enrolled): void {
        this.enrolledState.set(enrolled);
        this.picksState.set({});
        this.codesState.set([]);
        this.isAddingState.set(false);
    }

    addCode(code: string): void {
        this.codesState.update((codes) => [...new Set([...codes, code])]);
    }

    removeCode(code: string): void {
        this.codesState.update((codes) =>
            codes.filter((other) => other !== code)
        );
    }

    setAmount(classId: string, amount: number): void {
        this.change(classId, { amount });
    }

    toggleOption(classId: string, optionId: string): void {
        const optionIds = this.picks()[classId]?.optionIds ?? [];
        this.change(classId, {
            optionIds: optionIds.includes(optionId)
                ? optionIds.filter((id) => id !== optionId)
                : [...optionIds, optionId],
        });
    }

    private change(classId: string, change: Partial<ClassPick>): void {
        this.picksState.update((picks) =>
            picks[classId]
                ? { ...picks, [classId]: { ...picks[classId], ...change } }
                : picks
        );
    }

    private loadCatalog(): Observable<Array<OpenSemester>> {
        return this.request<{
            semesters: Array<{
                id: string;
                name: string;
                additionalInfoPanel?: AdditionalInfoPanel;
            }>;
        }>('semestersAvailableToEnroll').pipe(
            switchMap(({ semesters }) =>
                this.request<
                    Record<
                        string,
                        {
                            classes: Array<SemesterClass>;
                            groups: Array<SemesterClassGroup>;
                        }
                    >
                >(
                    'classesBySemester',
                    semesters.map(({ id }) => id)
                ).pipe(
                    map((bySemester) =>
                        semesters.map((semester) => ({
                            ...semester,
                            ...onlyOpen(bySemester[semester.id]),
                        }))
                    )
                )
            )
        );
    }

    private loadCosts(request: BasketRequest): Observable<BasketCosts> {
        if (request.classes.length === 0) {
            return of({ discountAmounts: [], finalTotal: 0, originalTotal: 0 });
        }
        return timer(150).pipe(
            switchMap(() =>
                this.request<BasketCosts>('calculateBasket', request)
            )
        );
    }

    private request<T>(name: string, body?: unknown): Observable<T> {
        return requestOrThrow<T>(this.functions, name, body);
    }
}

function onlyOpen(
    semester:
        | { classes: Array<SemesterClass>; groups: Array<SemesterClassGroup> }
        | undefined
) {
    const now = Date.now();
    const isOpen = ({ registrationEndMs }: SemesterClass) =>
        registrationEndMs >= now;
    const groups = semester?.groups ?? [];
    return {
        // A bundle with a closed class can't be sold whole; its open classes can.
        classes: [
            ...(semester?.classes ?? []),
            ...groups
                .filter((group) => !group.classes.every(isOpen))
                .flatMap((group) => group.classes),
        ]
            .filter(isOpen)
            .sort((a, b) => a.startMs - b.startMs),
        groups: groups
            .filter((group) => group.classes.every(isOpen))
            .sort((a, b) => a.classes[0].startMs - b.classes[0].startMs),
    };
}
