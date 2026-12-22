import { type Answers, isAsked, listAt, readAnswer, unbroken } from './answers';
import type { Screen, ScreenPart, TextQuestion } from './screen';

export interface GivenAnswer {
    question: string;
    answer: string;
}

const NONE = 'None';
const DAY = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'long',
    timeZone: 'UTC',
});

/**
 * Every question on a screen with the answer on file. Made from the questions
 * themselves, because a parent who says "Still correct" has to have seen
 * everything, including questions added later.
 */
export function describeEveryAnswer(
    screen: Screen,
    saved: object
): Array<GivenAnswer> {
    const answers = saved as Answers;
    return screen.parts
        .filter((part) => isAsked(part, answers))
        .flatMap((part) => describePart(part, answers));
}

function describePart(part: ScreenPart, answers: Answers): Array<GivenAnswer> {
    const ofText = (question: TextQuestion): GivenAnswer => ({
        question: question.label,
        answer: textOf(question, readAnswer(answers, question.path)) || NONE,
    });
    switch (part.type) {
        case 'note':
            return [];
        case 'text':
            return [ofText(part.question)];
        case 'row':
            return part.questions.map(ofText);
        case 'choice': {
            const { label, path, options } = part.question;
            const chosen = readAnswer(answers, path);
            return [
                {
                    question: label,
                    answer:
                        options.find(({ value }) => value === chosen)?.label ??
                        NONE,
                },
            ];
        }
        case 'date': {
            const { label, path } = part.question;
            const day = readAnswer(answers, path);
            return [
                {
                    question: label,
                    answer:
                        typeof day === 'string' && day
                            ? DAY.format(new Date(day))
                            : NONE,
                },
            ];
        }
        case 'list': {
            const { item, path, each } = part.question;
            const given = listAt(answers, path).map((entry) =>
                each
                    .map((question) =>
                        textOf(question, (entry as Answers)[question.path])
                    )
                    .filter(Boolean)
                    .join(', ')
            );
            return given.length > 0
                ? given.map((answer, index) => ({
                      question: `${item} ${index + 1}`,
                      answer,
                  }))
                : [{ question: item, answer: NONE }];
        }
    }
}

const textOf = ({ kind }: TextQuestion, value: unknown): string => {
    const text = String(value ?? '').trim();
    return kind === 'phone' ? unbroken(text) : text;
};
