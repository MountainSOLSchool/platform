import type { AnswerKey } from '../model';

export interface Question {
    key: AnswerKey;
    question: string;
    help: string;
    /** Ways to begin, so nobody faces an empty box. */
    starts: string[];
}

export const QUESTIONS: Question[] = [
    {
        key: 'problem',
        question: 'What is the problem?',
        help: 'Describe it in a place you know, like your school, your street or a creek nearby. What have you seen there?',
        starts: [
            'At our school, ',
            'In the creek near my house, ',
            'In my town, ',
        ],
    },
    {
        key: 'why',
        question: 'Why does it matter to you?',
        help: 'Tell how it affects you, your family or your town. National Geographic looks for a personal connection.',
        starts: ['I care about this because ', 'My family '],
    },
    {
        key: 'fix',
        question: 'What is your idea for solving it?',
        help: 'Describe something people where you live could really do. Who would help, and what would they need?',
        starts: ['We could ', 'Our school could ', 'My idea is to '],
    },
    {
        key: 'act',
        question: 'What are you asking people to do?',
        help: 'Your video ends with one clear thing a viewer can do, like coming to a clean-up or changing a habit at home.',
        starts: ['You can help by ', 'Join us ', 'Ask your '],
    },
];
