import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';

const unit = (id: string, name: string, isRepeatable = false) => ({
    id,
    name,
    description: '',
    category: '',
    isRepeatable,
    prereqUnitIds: [],
});

/** For tests: a few units, one of them also there as an unused copy. */
export const CURRICULUM: FullUnitsAndPathsResponse = {
    paths: [
        {
            id: 'ranger',
            name: 'Ranger',
            description: '',
            unitIds: ['cookfires', 'knots', 'aid'],
            electives: [{ name: 'Any', unitIds: ['tarps', 'trail'] }],
        },
    ],
    units: Object.fromEntries(
        [
            unit('cookfires', 'Fire 2.3: Cookfires'),
            unit('knots', 'Shelter 1.2: Knots Intensive'),
            unit('knots-copy', 'Shelter 1.2: Knots intensive'),
            unit('tarps', 'Shelter 1.1: Basic tarpology'),
            unit('aid', 'Medic 1.1: Basic first aid I'),
            unit('hunting', 'Food 2.6: Hunter Safety'),
            unit('trail', 'Community 2.2: Trail work', true),
        ].map((u) => [u.id, u])
    ),
};
