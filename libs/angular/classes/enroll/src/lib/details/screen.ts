import type { FamilyProblem } from '@sol/student/domain';

export interface TextQuestion {
    /** Where the answer lives, like `contact.email`. */
    path: string;
    label: string;
    hint?: string;
    kind?: 'text' | 'email' | 'phone' | 'long';
    isOptional?: boolean;
    /** Lets the phone offer the parent's own saved details. */
    autocomplete?: string;
    inputmode?: 'numeric' | 'decimal';
}

export interface ChoiceQuestion {
    path: string;
    label: string;
    hint?: string;
    options: Array<{ label: string; value: string | boolean }>;
}

/** A birthday: three boxes, answered like 2016-6-15. */
export interface DateQuestion {
    path: string;
    label: string;
    hint?: string;
}

/** People, or anything else a parent can list several of. */
export interface ListQuestion {
    path: string;
    /** Sets the list apart from the questions above it. */
    title?: string;
    intro?: string;
    /** The first ones can't be removed. */
    fewest: number;
    /** What one is called, like "Emergency contact". */
    item: string;
    add: string;
    /** Asked about each one; paths continue from it. */
    each: Array<TextQuestion>;
}

export type ScreenPart = (
    | { type: 'text'; question: TextQuestion }
    | { type: 'row'; questions: Array<TextQuestion> }
    | { type: 'choice'; question: ChoiceQuestion }
    | { type: 'date'; question: DateQuestion }
    | { type: 'list'; question: ListQuestion }
    | { type: 'note'; text: string }
) & {
    /** Ask only after this answer. */
    when?: { path: string; is: string | boolean };
};

export interface Screen {
    /** In the address, and in usage counts. Says nothing about a child. */
    id: string;
    /** Unique across the family. Names its unfinished answers. */
    key: string;
    title: string;
    intro?: string;
    sections: Array<string>;
    parts: Array<ScreenPart>;
    check(answers: unknown): {
        changes: object;
        problems: Array<FamilyProblem>;
    };
}

/** A screen whose sections and checked answers are known. */
export interface ScreenFor<Saved> extends Screen {
    sections: Array<keyof Saved & string>;
    check(answers: unknown): {
        changes: Partial<Saved>;
        problems: Array<FamilyProblem>;
    };
}

export const MOST_ITEMS = 10;

export const YES_OR_NO: ChoiceQuestion['options'] = [
    { label: 'Yes', value: true },
    { label: 'No', value: false },
];

export const text = (question: TextQuestion): ScreenPart => ({
    type: 'text',
    question,
});

export const choice = (question: ChoiceQuestion): ScreenPart => ({
    type: 'choice',
    question,
});
