import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    linkedSignal,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UsageCountService } from '@sol/angular/usage-counts';
import type {
    AlsoUpdate,
    Family,
    FamilyPerson,
    FamilySection,
} from '@sol/student/domain';
import { map } from 'rxjs';
import { AnswerFieldComponent, fieldId } from './answer-field.component';
import {
    addPerson,
    Answers,
    describeSection,
    findProblems,
    finishAnswers,
    followContact,
    peopleAt,
    readAnswer,
    removePerson,
    startAnswers,
    writeAnswer,
} from './answers';
import {
    FAMILY_SCREENS,
    findScreen,
    INSURANCE_QUESTIONS,
    MOST_PEOPLE,
    PeopleQuestion,
    TextQuestion,
} from './family-screens';
import { FamilyStore } from './family.store';

/** A child who has their own version of something on this screen. */
interface Difference {
    section: FamilySection;
    childId: string;
    name: string;
    theirs: Array<string>;
}

const SECTION_NAMES: Record<FamilySection, string> = {
    contact: 'contact details',
    address: 'home address',
    guardians: 'parents and guardians',
    emergencyContacts: 'emergency contacts',
    pickup: 'pickup details',
    doctor: 'doctor',
    insurance: 'insurance',
};

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-family-screen',
    imports: [AnswerFieldComponent, MatButton, MatIcon, RouterLink],
    templateUrl: './family-screen.component.html',
    styleUrls: ['./details.css', './family-screen.component.css'],
})
export class FamilyScreenComponent {
    protected readonly store = inject(FamilyStore);
    private readonly router = inject(Router);
    private readonly usageCounts = inject(UsageCountService);

    protected readonly insuranceQuestions = INSURANCE_QUESTIONS;
    protected readonly mostPeople = MOST_PEOPLE;
    protected readonly fieldId = fieldId;
    protected readonly sectionNames = SECTION_NAMES;

    private readonly screenId = toSignal(
        inject(ActivatedRoute).paramMap.pipe(
            map((params) => params.get('screen'))
        )
    );
    protected readonly screen = computed(() => findScreen(this.screenId()));

    protected readonly answers = linkedSignal<Answers>(() => {
        const screen = this.screen();
        if (!screen || !this.store.loaded.hasValue()) return {};
        return (
            this.store.unsaved(screen.id) ??
            startAnswers(screen, this.store.family(), this.store.accountEmail())
        );
    });
    protected readonly wasTried = linkedSignal({
        source: this.screenId,
        computation: () => false,
    });
    protected readonly isSaving = signal(false);
    protected readonly couldNotSave = linkedSignal({
        source: this.screenId,
        computation: () => false,
    });

    protected readonly problems = computed(() => {
        const screen = this.screen();
        return screen ? findProblems(screen, this.answers()) : [];
    });
    protected readonly listedProblems = computed(() =>
        this.wasTried()
            ? this.problems().map(({ field, message }) => ({
                  field,
                  text: `${this.labelOf(field)}: ${message.charAt(0).toLowerCase()}${message.slice(1)}`,
              }))
            : []
    );

    /** Emergency contacts who could be allowed to pick up, with one tap. */
    protected readonly pickupSuggestions = computed<Array<FamilyPerson>>(() => {
        if (this.screen()?.id !== 'pickup') return [];
        const names = peopleAt(this.answers(), 'pickup.people').map((person) =>
            (person as FamilyPerson).name.trim().toLowerCase()
        );
        return (this.store.family().emergencyContacts ?? []).filter(
            ({ name }) => !names.includes(name.trim().toLowerCase())
        );
    });

    protected readonly differences = computed<Array<Difference>>(() => {
        const sections = this.screen()?.sections ?? [];
        return this.store.children().flatMap((child) =>
            sections
                .filter((section) => child.different[section])
                .map((section) => ({
                    section,
                    childId: child.id,
                    name: child.firstName,
                    theirs: describeSection(section, child.different),
                }))
        );
    });
    protected readonly alsoUpdate = linkedSignal<
        string | null | undefined,
        AlsoUpdate
    >({ source: this.screenId, computation: () => ({}) });

    private readonly summary =
        viewChild<ElementRef<HTMLElement>>('problemSummary');

    private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

    constructor() {
        // One component serves every screen, so moving on isn't a new page to
        // the browser: go to the top and tell screen readers where we are.
        effect(() => {
            this.screenId();
            const heading = untracked(this.heading)?.nativeElement;
            heading?.focus({ preventScroll: true });
            window.scrollTo({ top: 0, behavior: 'instant' });
        });
    }

    protected textAt(path: string): string {
        const answer = readAnswer(this.answers(), path);
        return typeof answer === 'string' ? answer : '';
    }

    protected isInsured(): unknown {
        return readAnswer(this.answers(), 'insurance.isInsured');
    }

    protected peopleIn({ path }: PeopleQuestion): Array<unknown> {
        return peopleAt(this.answers(), path);
    }

    /** `each` with full paths. Kept per person, so typing doesn't rebuild it. */
    protected questionsFor(
        { path, each }: PeopleQuestion,
        index: number
    ): Array<TextQuestion> {
        const key = `${path}.${index}`;
        let questions = this.personQuestions.get(key);
        if (!questions) {
            questions = each.map((question) => ({
                ...question,
                path: `${key}.${question.path}`,
            }));
            this.personQuestions.set(key, questions);
        }
        return questions;
    }
    private readonly personQuestions = new Map<string, Array<TextQuestion>>();

    protected problemAt(path: string): string | undefined {
        return this.problems().find(({ field }) => field === path)?.message;
    }

    protected answer(path: string, value: unknown): void {
        this.change(writeAnswer(this.answers(), path, value));
    }

    protected add({ path }: PeopleQuestion): void {
        const index = peopleAt(this.answers(), path).length;
        this.change(addPerson(this.answers(), path));
        this.focusSoon(`${path}.${index}.name`);
    }

    protected addSuggested(person: FamilyPerson): void {
        this.change(addPerson(this.answers(), 'pickup.people', person));
    }

    protected remove({ path }: PeopleQuestion, index: number): void {
        this.change(removePerson(this.answers(), path, index));
    }

    protected isIncluded({ section, childId }: Difference): boolean {
        return !!this.alsoUpdate()[section]?.includes(childId);
    }

    protected include(
        { section, childId }: Difference,
        isIncluded: boolean
    ): void {
        this.alsoUpdate.update((chosen) => {
            const others = (chosen[section] ?? []).filter(
                (id) => id !== childId
            );
            return {
                ...chosen,
                [section]: isIncluded ? [...others, childId] : others,
            };
        });
    }

    protected goTo(path: string): void {
        document.getElementById(fieldId(path))?.focus();
    }

    protected async submit(event: Event): Promise<void> {
        event.preventDefault();
        const screen = this.screen();
        if (!screen || this.isSaving()) return;
        this.couldNotSave.set(false);
        if (this.problems().length > 0) {
            this.wasTried.set(true);
            this.usageCounts.countEvent(`enroll-details-${screen.id}-errors`);
            setTimeout(() => this.summary()?.nativeElement.focus());
            return;
        }
        this.isSaving.set(true);
        try {
            const problems = await this.store.save({
                changes: this.changesToSave(),
                alsoUpdate: this.alsoUpdate(),
            });
            if (problems.length > 0) throw new Error('Refused by the server');
            this.store.keepUnsaved(screen.id, undefined);
            await this.router.navigate(this.whereNext(screen.id));
        } catch {
            this.couldNotSave.set(true);
        } finally {
            this.isSaving.set(false);
        }
    }

    private changesToSave(): Partial<Family> {
        const screen = this.screen();
        const changes = screen ? finishAnswers(screen, this.answers()) : {};
        const { contact, guardians } = this.store.family();
        const followed =
            changes.contact &&
            followContact(contact, changes.contact, guardians);
        return followed ? { ...changes, guardians: followed } : changes;
    }

    /** The next unfinished screen after this one; otherwise back to the list. */
    private whereNext(screenId: string): Array<string> {
        const position = FAMILY_SCREENS.findIndex(({ id }) => id === screenId);
        const next = this.store
            .screens()
            .slice(position + 1)
            .find(({ isDone }) => !isDone);
        return next ? ['/enroll/details', next.screen.id] : ['/enroll/details'];
    }

    private change(answers: Answers): void {
        this.answers.set(answers);
        const screen = this.screen();
        if (screen) this.store.keepUnsaved(screen.id, answers);
    }

    private labelOf(field: string): string {
        if (field === 'insurance.isInsured') return 'Health insurance';
        for (const part of this.screen()?.parts ?? []) {
            if (part.type === 'text' && part.question.path === field) {
                return part.question.label;
            }
            if (
                part.type === 'people' &&
                field.startsWith(part.question.path)
            ) {
                const [index, key] = field
                    .slice(part.question.path.length + 1)
                    .split('.');
                const question = part.question.each.find((q) => q.path === key);
                return question
                    ? `${part.question.person} ${Number(index) + 1}, ${question.label.toLowerCase()}`
                    : part.question.person;
            }
        }
        return (
            INSURANCE_QUESTIONS.find(({ path }) => path === field)?.label ??
            field
        );
    }

    private focusSoon(path: string): void {
        setTimeout(() => this.goTo(path));
    }
}
