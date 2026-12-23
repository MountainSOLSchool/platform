import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    linkedSignal,
    model,
    output,
    untracked,
    viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { UsageCountService } from '@sol/angular/usage-counts';
import { AnswerFieldComponent } from './answer-field.component';
import {
    addItem,
    Answers,
    findProblems,
    isAsked,
    listAt,
    readAnswer,
    removeItem,
    writeAnswer,
} from './answers';
import { ChoiceFieldComponent } from './choice-field.component';
import { DateFieldComponent } from './date-field.component';
import { fieldId } from './field-id';
import {
    ListQuestion,
    MOST_ITEMS,
    Screen,
    ScreenPart,
    TextQuestion,
} from './screen';

export interface Suggestions {
    /** The list they can be added to. */
    path: string;
    label: string;
    items: Array<{ name: string }>;
}

/** Any screen of questions: asks them, explains mistakes, and hands them on. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-answer-form',
    imports: [
        AnswerFieldComponent,
        ChoiceFieldComponent,
        DateFieldComponent,
        MatButton,
        MatIcon,
    ],
    templateUrl: './answer-form.component.html',
    styleUrls: ['./details.css', './fields.css', './answer-form.component.css'],
})
export class AnswerFormComponent {
    private readonly usageCounts = inject(UsageCountService);

    readonly screen = input.required<Screen>();
    readonly answers = model.required<Answers>();
    readonly suggestions = input<Suggestions>();
    readonly isSaving = input(false);
    readonly couldNotSave = input(false);
    readonly saveLabel = input('Save and continue');
    /** Only when there's nothing to fix. */
    readonly save = output<void>();

    protected readonly mostItems = MOST_ITEMS;

    private readonly screenKey = computed(() => this.screen().key);
    protected readonly wasTried = linkedSignal({
        source: this.screenKey,
        computation: () => false,
    });
    protected readonly parts = computed(() =>
        this.screen().parts.filter((part) => isAsked(part, this.answers()))
    );
    protected readonly problems = computed(() =>
        findProblems(this.screen(), this.answers())
    );
    protected readonly listedProblems = computed(() =>
        this.wasTried()
            ? this.problems().map(({ field, message }) => ({
                  field,
                  text: `${this.labelOf(field)}: ${message.charAt(0).toLowerCase()}${message.slice(1)}`,
              }))
            : []
    );
    /** `each` with full paths. Kept, so typing doesn't rebuild the boxes. */
    private readonly itemQuestions = computed(() => {
        this.screen();
        return new Map<string, Array<TextQuestion>>();
    });

    private readonly summary =
        viewChild<ElementRef<HTMLElement>>('problemSummary');
    private readonly heading =
        viewChild.required<ElementRef<HTMLElement>>('heading');

    constructor() {
        // One component can serve several screens in a row, which isn't a new
        // page to the browser: go to the top and tell screen readers.
        effect(() => {
            this.screenKey();
            untracked(this.heading).nativeElement.focus({
                preventScroll: true,
            });
            window.scrollTo({ top: 0, behavior: 'instant' });
        });
    }

    protected keyOf(part: ScreenPart): string {
        switch (part.type) {
            case 'note':
                return part.text;
            case 'row':
                return part.questions[0].path;
            default:
                return part.question.path;
        }
    }

    protected valueAt(path: string): unknown {
        return readAnswer(this.answers(), path);
    }

    protected textAt(path: string): string {
        const answer = this.valueAt(path);
        return typeof answer === 'string' ? answer : '';
    }

    protected itemsIn({ path }: ListQuestion): Array<unknown> {
        return listAt(this.answers(), path);
    }

    protected questionsFor(
        { path, each }: ListQuestion,
        index: number
    ): Array<TextQuestion> {
        const known = this.itemQuestions();
        const key = `${path}.${index}`;
        const questions =
            known.get(key) ??
            each.map((question) => ({
                ...question,
                path: `${key}.${question.path}`,
            }));
        known.set(key, questions);
        return questions;
    }

    protected nameOf(question: ListQuestion, index: number): string {
        return (
            this.textAt(`${question.path}.${index}.name`) ||
            `${question.item} ${index + 1}`
        );
    }

    protected problemAt(path: string): string | undefined {
        return this.problems().find(({ field }) => field === path)?.message;
    }

    protected answer(path: string, value: unknown): void {
        this.answers.set(writeAnswer(this.answers(), path, value));
    }

    protected add(question: ListQuestion): void {
        const index = this.itemsIn(question).length;
        this.answers.set(addItem(this.answers(), question));
        setTimeout(() => this.goTo(`${question.path}.${index}.name`));
    }

    protected addSuggested(question: ListQuestion, item: object): void {
        this.answers.set(addItem(this.answers(), question, item));
    }

    protected remove({ path }: ListQuestion, index: number): void {
        this.answers.set(removeItem(this.answers(), path, index));
    }

    protected goTo(path: string): void {
        document.getElementById(fieldId(path))?.focus();
    }

    protected submit(event: Event): void {
        event.preventDefault();
        if (this.isSaving()) return;
        if (this.problems().length === 0) {
            this.save.emit();
            return;
        }
        this.wasTried.set(true);
        this.usageCounts.countEvent(
            `enroll-details-${this.screen().id}-errors`
        );
        setTimeout(() => this.summary()?.nativeElement.focus());
    }

    private labelOf(field: string): string {
        for (const part of this.screen().parts) {
            if (part.type === 'note') continue;
            if (part.type === 'list') {
                const { path, item, each } = part.question;
                if (field !== path && !field.startsWith(`${path}.`)) continue;
                const [index, key] = field.slice(path.length + 1).split('.');
                const question = each.find((q) => q.path === key);
                return question
                    ? `${item} ${Number(index) + 1}, ${question.label.toLowerCase()}`
                    : item;
            }
            const questions =
                part.type === 'row' ? part.questions : [part.question];
            const question = questions.find(({ path }) => path === field);
            if (question) return question.label.replace(/\?$/, '');
        }
        return field;
    }
}
