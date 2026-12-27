import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    Injector,
    linkedSignal,
    signal,
    untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NightHillsComponent } from '@sol/header';
import { SemesterClass } from '@sol/classes/domain';
import { MarkdownComponent } from 'ngx-markdown';
import { findLinked } from '../basket';
import { describeGrade, money } from '../describe-class';
import { FamilyStore } from '../details/family.store';
import { EnrollSteps } from '../enroll-steps';
import { EnrollStore } from '../enroll.store';
import { ClassBundleComponent } from './class-bundle.component';
import { ClassCardComponent } from './class-card.component';
import { OrderSummaryComponent } from './order-summary.component';
import { SemesterInfoComponent } from './semester-info.component';

/** With this few classes, scanning beats typing. */
const SEARCH_FROM = 9;

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-class-picker-step',
    imports: [
        ClassBundleComponent,
        ClassCardComponent,
        MarkdownComponent,
        MatButton,
        MatFormField,
        MatInput,
        MatLabel,
        NightHillsComponent,
        OrderSummaryComponent,
        RouterLink,
        SemesterInfoComponent,
    ],
    templateUrl: './class-picker.component.html',
    styleUrl: './class-picker.component.css',
})
export class ClassPickerComponent {
    protected readonly store = inject(EnrollStore);
    protected readonly family = inject(FamilyStore);
    protected readonly steps = inject(EnrollSteps);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);

    protected readonly describeGrade = describeGrade;
    protected readonly money = money;

    protected readonly semesterId = linkedSignal(
        () => this.store.semesters()[0]?.id
    );
    protected readonly semester = computed(() =>
        this.store.semesters().find(({ id }) => id === this.semesterId())
    );
    private readonly classes = computed(() => {
        const semester = this.semester();
        return semester
            ? [
                  ...semester.classes,
                  ...semester.groups.flatMap((group) => group.classes),
              ]
            : [];
    });

    protected readonly grade = signal<number | undefined>(undefined);
    protected readonly search = signal('');
    protected readonly showSearch = computed(
        () => this.classes().length >= SEARCH_FROM
    );
    protected readonly grades = computed(() => {
        const ranges = this.classes().filter(
            ({ gradeRangeEnd }) => gradeRangeEnd
        );
        const lowest = Math.min(...ranges.map((c) => c.gradeRangeStart));
        const highest = Math.max(...ranges.map((c) => c.gradeRangeEnd));
        return ranges.length === 0
            ? []
            : Array.from(
                  { length: highest - lowest + 1 },
                  (_, index) => lowest + index
              );
    });

    protected readonly shownClasses = computed(
        () => this.semester()?.classes.filter((c) => this.matches(c)) ?? []
    );
    protected readonly shownGroups = computed(
        () =>
            this.semester()?.groups.filter(({ classes }) =>
                classes.some((c) => this.matches(c))
            ) ?? []
    );
    protected readonly nothingShown = computed(
        () =>
            this.shownClasses().length === 0 && this.shownGroups().length === 0
    );

    constructor() {
        const linkedId = this.route.snapshot.queryParamMap.get('add');
        if (linkedId === null) return;
        const adding = effect(() => {
            const semesters = this.store.semesters();
            if (semesters.length === 0) return;
            untracked(() => {
                const linked = findLinked(linkedId, semesters);
                if (linked) {
                    this.store.add([linked]);
                    this.semesterId.set(linked.semesterId);
                    this.scrollTo(linked);
                }
                // Or going back here would add it again after it's removed.
                this.router.navigate([], {
                    relativeTo: this.route,
                    queryParams: { add: null },
                    queryParamsHandling: 'merge',
                    replaceUrl: true,
                });
            });
            adding.destroy();
        });
    }

    /** It may be well down the list, where nobody would see it's picked. */
    private scrollTo({ id }: SemesterClass): void {
        afterNextRender(
            () =>
                this.element.nativeElement
                    .querySelector(`[data-class-id="${CSS.escape(id)}"]`)
                    ?.scrollIntoView({ block: 'start', behavior: 'instant' }),
            { injector: this.injector }
        );
    }

    private matches(aClass: SemesterClass): boolean {
        const grade = this.grade();
        const search = this.search().trim().toLowerCase();
        const fitsGrade =
            grade === undefined ||
            !aClass.gradeRangeEnd ||
            (grade >= aClass.gradeRangeStart && grade <= aClass.gradeRangeEnd);
        return (
            fitsGrade &&
            [aClass.title, aClass.description, aClass.location].some((text) =>
                text?.toLowerCase().includes(search)
            )
        );
    }

    protected gradeChanged(event: Event): void {
        const value = (event.target as HTMLSelectElement).value;
        this.grade.set(value === '' ? undefined : Number(value));
    }

    protected searchChanged(event: Event): void {
        this.search.set((event.target as HTMLInputElement).value);
    }

    protected clearFilters(): void {
        this.grade.set(undefined);
        this.search.set('');
    }

    /** Straight to paying for a family with nothing else left to do. */
    protected next(): void {
        const isKnown =
            this.family.loaded.hasValue() && this.family.hasChosenGoing();
        this.router.navigate([
            isKnown
                ? (this.steps.before()?.link?.path ?? '/enroll/pay')
                : '/enroll/who',
        ]);
    }
}
