import { readyUnitTitles } from './ready-units';

const unit = (id: string, more = {}) => ({
    id,
    name: `Fire 1.1: ${id}`,
    description: '',
    category: 'fire',
    isRepeatable: false,
    prereqUnitIds: [],
    ...more,
});

describe('readyUnitTitles', () => {
    const units = {
        Tinder: unit('Tinder'),
        Cookfires: unit('Cookfires', { prereqUnitIds: ['Tinder'] }),
        Trail: unit('Trail', { isRepeatable: true }),
    };
    const taught = ['Tinder', 'Cookfires', 'Trail', 'deleted'];

    it('waits for what comes first', () => {
        expect(readyUnitTitles(taught, new Set(), units)).toEqual(['Tinder']);
    });

    it('leaves out what is already learned', () => {
        expect(readyUnitTitles(taught, new Set(['Tinder']), units)).toEqual([
            'Cookfires',
        ]);
    });
});
