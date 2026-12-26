import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SemesterClass } from '@sol/classes/domain';
import { of, throwError } from 'rxjs';
import { FamilyStore } from '../details/family.store';
import { UnitReadiness } from './unit-readiness';

const unit = (id: string) => ({
    id,
    name: id,
    description: '',
    category: 'fire',
    isRepeatable: false,
    prereqUnitIds: [],
});
const curriculum = {
    paths: [],
    units: { Fire: unit('Fire'), Knots: unit('Knots') },
};
const aClass = { id: 'winter', unitIds: ['Fire', 'Knots'] } as SemesterClass;
const child = (firstName: string, more: object) => ({
    firstName,
    enrolledClassIds: [],
    ...more,
});

describe('UnitReadiness', () => {
    async function readyFor(
        children: Array<object>,
        answer = of<unknown>(curriculum)
    ) {
        const { CurriculumLoader } = await import('@sol/angular/units');
        TestBed.configureTestingModule({
            providers: [
                UnitReadiness,
                {
                    provide: FamilyStore,
                    useValue: { children: signal(children) },
                },
                {
                    provide: CurriculumLoader,
                    useValue: { curriculum: answer },
                },
            ],
        });
        const readiness = TestBed.inject(UnitReadiness);
        TestBed.tick();
        await new Promise((resolve) => setTimeout(resolve));
        return readiness.readyFor(aClass);
    }

    it('names the new units for a child who has learned something', async () => {
        expect(
            await readyFor([child('Fern', { completedUnitIds: ['Fire'] })])
        ).toEqual([{ firstName: 'Fern', units: 'Knots' }]);
    });

    it.each([
        ['a new child', { completedUnitIds: [] }],
        ['an answer from an earlier release', {}],
        ['a child who knows it all', { completedUnitIds: ['Fire', 'Knots'] }],
        [
            'a child already in the class',
            { completedUnitIds: ['Fire'], enrolledClassIds: ['winter'] },
        ],
    ])('says nothing for %s', async (_, more) => {
        expect(await readyFor([child('Fern', more)])).toEqual([]);
    });

    it('says nothing when the units cannot load', async () => {
        expect(
            await readyFor(
                [child('Fern', { completedUnitIds: ['Fire'] })],
                throwError(() => new Error('offline'))
            )
        ).toEqual([]);
    });
});
