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
        question: 'What is going wrong?',
        help: 'Name a real place near you. What did you see there?',
        starts: ['At our creek, ', 'Every day at school, ', 'Near my house, '],
    },
    {
        key: 'why',
        question: 'Why do you care?',
        help: 'Tell it like you would tell a friend. This is the part people remember.',
        starts: ['I grew up ', 'It makes me ', 'My family '],
    },
    {
        key: 'fix',
        question: 'What could we do about it?',
        help: 'One thing that could really happen here. Who would help?',
        starts: ['We could ', 'Our class could ', 'What if '],
    },
    {
        key: 'act',
        question: 'What should people do next?',
        help: 'One clear thing the person watching can do this week.',
        starts: ['Come to ', 'This week, ', 'Ask your '],
    },
];
