import { toOakPaths, unitLead, unitTitle } from './curriculum';

describe('curriculum', () => {
    it.each([
        ['Fire 1.2: Wet fires', 'Wet fires'],
        ['Give Back 3 Trail work', 'Trail work'],
        ['Knife Safety', 'Knife Safety'],
    ])('calls %s "%s"', (name, title) => {
        expect(unitTitle(name)).toBe(title);
    });

    it('opens with the first sentence, and a second if it is short', () => {
        expect(unitLead('Build a fire. Keep it safe.')).toBe(
            'Build a fire. Keep it safe.'
        );
        const long = 'word '.repeat(30).trim();
        expect(unitLead(`Build a fire. ${long}.`)).toBe('Build a fire.');
    });

    it('reads a list as sentences', () => {
        expect(unitLead('- Scene safety - Primary survey')).toBe(
            'Scene safety. Primary survey.'
        );
    });

    it.each([
        '',
        undefined,
        'Description needed',
        'Teachers: ask first.',
        'We should not teach this yet.',
    ])('shows nothing for "%s"', (description) => {
        expect(unitLead(description)).toBe('');
    });

    it('groups required units by skill and leaves choices out', () => {
        const unit = (id: string, category: string) => ({
            id,
            name: id,
            description: '',
            category,
            isRepeatable: false,
            prereqUnitIds: [],
        });
        expect(
            toOakPaths(
                [
                    {
                        id: 'scout',
                        name: 'Scout',
                        description: '',
                        unitIds: ['a', 'b', 'c', 'gone', 'pick'],
                        electives: [{ name: 'Give Back', unitIds: ['pick'] }],
                    },
                ],
                {
                    a: unit('a', 'fire'),
                    b: unit('b', 'food'),
                    c: unit('c', 'fire'),
                    pick: unit('pick', 'fire'),
                }
            )
        ).toEqual([
            {
                name: 'Scout',
                groups: [
                    { name: 'Fire', units: ['a', 'c'] },
                    { name: 'Food', units: ['b'] },
                ],
                choices: ['Give Back'],
            },
        ]);
    });
});
