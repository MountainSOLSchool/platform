import { CURRICULUM } from './curriculum.test-helper';
import {
    choosableUnits,
    suggestUnits,
    type TaughtClass,
} from './suggest-units';

const taught = (change: Partial<TaughtClass>): TaughtClass => ({
    id: 'this',
    name: 'Creek Walk',
    description: '',
    unitIds: [],
    ...change,
});
const suggest = (
    change: Partial<TaughtClass>,
    others: Array<TaughtClass> = []
) =>
    suggestUnits(taught(change), others, CURRICULUM).map(
        ({ unitId, reason }) => [unitId, reason]
    );

describe('suggestUnits', () => {
    const before = 'Taught when this class ran before';

    it('starts with what the class taught before, however it was typed', () => {
        const others = [
            taught({ id: 'a', name: 'camp cooking', unitIds: ['cookfires'] }),
            taught({ id: 'b', name: 'Camp Cooking!', unitIds: ['cookfires'] }),
            taught({ id: 'c', name: 'Camp Cooking' }),
        ];
        expect(suggest({ name: 'Camp Cooking' }, others)).toEqual([
            ['cookfires', before],
        ]);
    });

    it('says nothing about classes that teach something new each time', () => {
        const others = [
            taught({ id: 'a', name: 'Zorros', unitIds: ['cookfires'] }),
            taught({ id: 'b', name: 'Zorros', unitIds: ['aid'] }),
        ];
        expect(suggest({ name: 'Zorros' }, others)).toEqual([]);
    });

    it('matches a word in the name', () => {
        expect(suggest({ name: 'Tarpology and Hamping' })).toEqual([
            ['tarps', 'Matches its name'],
        ]);
    });

    it('needs more than one word from a description', () => {
        expect(suggest({ description: 'We tie knots.' })).toEqual([]);
        expect(suggest({ description: '<p>Learn first aid.</p>' })).toEqual([
            ['aid', 'Matches its description'],
        ]);
    });

    it('never offers the unused copy of a unit', () => {
        expect(suggest({ name: 'Knots' })).toEqual([
            ['knots', 'Matches its name'],
        ]);
        const ids = choosableUnits(CURRICULUM).map(({ id }) => id);
        expect(ids).not.toContain('knots-copy');
        expect(ids).toContain('hunting');
    });
});
