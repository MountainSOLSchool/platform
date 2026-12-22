import { checkSignature, checkWording, paragraphsOf } from './check-permission';

describe('checkSignature', () => {
    it.each([
        ['  Robin   Alder ', 'Robin Alder', []],
        ['Robin', 'Robin', ['Type your first and last name']],
        ['', '', ['Enter this to continue']],
        [undefined, '', ['Enter this to continue']],
        [{ a: 1 }, '', ['Enter this to continue']],
    ])('%j', (typed, name, messages) => {
        const checked = checkSignature(typed);
        expect(checked.name).toBe(name);
        expect(checked.problems.map(({ message }) => message)).toEqual(
            messages
        );
    });

    it('refuses a name too long to be one', () => {
        expect(checkSignature('R '.repeat(300)).problems).toHaveLength(1);
    });
});

describe('checkWording', () => {
    const wording = {
        title: 'Care',
        summary: ['We call.'],
        text: 'All of it.',
    };

    it('accepts whole documents', () => {
        expect(checkWording(wording)).toEqual({ wording, problems: [] });
    });

    it("doesn't need a summary", () => {
        const plain = { ...wording, summary: [] };
        expect(checkWording(plain)).toEqual({ wording: plain, problems: [] });
    });

    it.each([
        [{ ...wording, title: ' ' }, 'wording.title'],
        [{ ...wording, text: '' }, 'wording.text'],
        [{ ...wording, summary: Array(11).fill('Point') }, 'wording.summary'],
        [{ ...wording, summary: ['Fine', ''] }, 'summary.1'],
        [undefined, 'wording.text'],
    ])('refuses missing parts: %j', (typed, field) => {
        expect(
            checkWording(typed).problems.map((problem) => problem.field)
        ).toContain(field);
    });
});

it('splits text at blank lines only', () => {
    expect(paragraphsOf('One\nstill one\n\n  \nTwo\n')).toEqual([
        'One\nstill one',
        'Two',
    ]);
});
