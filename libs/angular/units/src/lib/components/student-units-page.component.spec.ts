import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RequestState } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';
import { of } from 'rxjs';
import { StudentUnitsPageComponent } from './student-units-page.component';

const unitsAndPaths: FullUnitsAndPathsResponse = {
    paths: [
        {
            id: 'ranger',
            name: 'Ranger',
            description: '',
            unitIds: ['fire'],
            electives: [],
        },
    ],
    units: {
        fire: {
            id: 'fire',
            name: 'Fire Building',
            description: 'Build a safe fire.',
            category: 'Fire',
            isRepeatable: false,
            prereqUnitIds: [],
        },
    },
};

const noOpenClasses = {
    semestersAvailableToEnroll: { semesters: [{ id: 'winter' }] },
    classesBySemester: { winter: { classes: [], groups: [] } },
};

// jsdom has none of these.
beforeAll(() => {
    URL.createObjectURL = jest.fn(() => 'blob:oak');
    URL.revokeObjectURL = jest.fn();
    window.matchMedia = jest.fn().mockReturnValue({ matches: false });
    window.ResizeObserver = class {
        observe = jest.fn();
        unobserve = jest.fn();
        disconnect = jest.fn();
    };
});

describe('StudentUnitsPageComponent', () => {
    const call = jest.fn();
    const answer = (answers: Record<string, unknown>) =>
        call.mockImplementation((name: string) =>
            of(RequestState.Loading, answers[name])
        );

    async function open(): Promise<{
        el: HTMLElement;
        settle: () => Promise<void>;
    }> {
        TestBed.configureTestingModule({
            providers: [
                { provide: FirebaseFunctionsService, useValue: { call } },
                {
                    provide: ActivatedRoute,
                    useValue: {
                        paramMap: of(convertToParamMap({ linkId: 'link-1' })),
                    },
                },
            ],
        });
        const fixture = TestBed.createComponent(StudentUnitsPageComponent);
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };
        await settle();
        return { el: fixture.nativeElement, settle };
    }

    beforeEach(() => {
        call.mockReset();
        answer({
            getStudentCompletedUnits: {
                student: { name: 'Robin', completed_units: ['fire'] },
            },
            fullUnitsAndPaths: unitsAndPaths,
            ...noOpenClasses,
        });
    });

    it('opens the private link and draws the oak', async () => {
        const { el } = await open();
        expect(call).toHaveBeenCalledWith('getStudentCompletedUnits', {
            studentId: 'link-1',
        });
        expect(el.querySelector('h1')?.textContent).toBe('Robin');
        expect(el.querySelector('img')?.getAttribute('src')).toBe('blob:oak');
    });

    it('draws the oak for a student with no completed units', async () => {
        answer({
            ...noOpenClasses,
            getStudentCompletedUnits: { student: { name: 'Robin' } },
            fullUnitsAndPaths: unitsAndPaths,
        });
        const { el } = await open();
        expect(el.querySelector('img')?.getAttribute('src')).toBe('blob:oak');
    });

    it.each(['getStudentCompletedUnits', 'fullUnitsAndPaths'])(
        'says so when %s fails, and can try again',
        async (failing) => {
            const answers: Record<string, unknown> = {
                ...noOpenClasses,
                getStudentCompletedUnits: { student: { name: 'Robin' } },
                fullUnitsAndPaths: unitsAndPaths,
            };
            answer({ ...answers, [failing]: RequestState.Error });
            const { el, settle } = await open();
            expect(el.querySelector('[role=alert]')?.textContent).toContain(
                "couldn't open this learning path"
            );

            answer(answers);
            el.querySelector('button')?.click();
            await settle();
            expect(el.querySelector('h1')?.textContent).toContain('Robin');
        }
    );

    it('lists every unit with what the student has learned', async () => {
        const { el } = await open();
        const units = el.querySelector('.units');
        expect(units?.textContent).toContain('Fire Building');
        expect(units?.textContent).toContain('Build a safe fire.');
        expect(units?.textContent).toContain('Learned');
    });

    it('shows everything in words for a path it cannot draw yet', async () => {
        answer({
            ...noOpenClasses,
            getStudentCompletedUnits: {
                student: { name: 'Robin', completed_units: ['fire'] },
            },
            fullUnitsAndPaths: {
                ...unitsAndPaths,
                paths: [{ ...unitsAndPaths.paths[0], name: 'Brand New' }],
            },
        });
        const { el } = await open();
        expect(el.querySelector('.units')?.textContent).toContain(
            'Fire Building'
        );
        expect(el.querySelector('.view')?.classList).toContain('missing');
    });

    it('still opens when the open classes cannot load', async () => {
        answer({
            getStudentCompletedUnits: { student: { name: 'Robin' } },
            fullUnitsAndPaths: unitsAndPaths,
            semestersAvailableToEnroll: RequestState.Error,
        });
        const { el } = await open();
        expect(el.querySelector('h1')?.textContent).toBe('Robin');
        expect(el.querySelector('[role=alert]')).toBeNull();
    });
});
