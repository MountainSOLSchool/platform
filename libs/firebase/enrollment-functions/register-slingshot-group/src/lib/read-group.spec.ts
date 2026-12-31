import { readGroup } from './read-group';

const group = {
    name: 'Sam Sample',
    email: 'sam@example.com',
    phone: '304-555-0117',
    organization: 'Sample Middle School',
    address: '1 Sample Road, Morgantown',
    questions: '',
    videos: '',
};

it('accepts a complete one, with or without the optional answers', () => {
    expect(readGroup({ ...group, name: ' Sam Sample ' })).toEqual(group);
    const { questions, videos, ...required } = group;
    expect(questions + videos).toBe('');
    expect(readGroup(required)).toEqual(group);
});

it.each([
    ['nothing', undefined],
    ['no name', { ...group, name: '  ' }],
    ['no phone', { ...group, phone: '' }],
    ['a bad email', { ...group, email: 'sam' }],
    ['something that is not text', { ...group, address: { a: 1 } }],
    ['an endless answer', { ...group, questions: 'a'.repeat(2001) }],
])('refuses %s', (_, data) => {
    expect(readGroup(data)).toBeUndefined();
});

it('keeps an answer from running as a formula, and drops extras', () => {
    const read = readGroup({ ...group, questions: '=IMPORTXML("x")', a: 1 });
    expect(read?.questions).toBe('\'=IMPORTXML("x")');
    expect(read).not.toHaveProperty('a');
});
