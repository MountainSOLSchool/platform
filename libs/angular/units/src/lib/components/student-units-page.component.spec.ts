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
        });
    });

    it('opens the private link and draws the tree', async () => {
        const { el } = await open();
        expect(call).toHaveBeenCalledWith('getStudentCompletedUnits', {
            studentId: 'link-1',
        });
        expect(el.querySelector('h1')?.textContent).toContain("Robin's Units");
        expect(el.querySelector('sol-unit-tree-chart svg')).not.toBeNull();
    });

    it('draws the tree for a student with no completed units', async () => {
        answer({
            getStudentCompletedUnits: { student: { name: 'Robin' } },
            fullUnitsAndPaths: unitsAndPaths,
        });
        const { el } = await open();
        expect(el.querySelector('sol-unit-tree-chart svg')).not.toBeNull();
    });

    it.each(['getStudentCompletedUnits', 'fullUnitsAndPaths'])(
        'says so when %s fails, and can try again',
        async (failing) => {
            const answers: Record<string, unknown> = {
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

    it('shows the details of the unit someone picks', async () => {
        const { el, settle } = await open();
        const unit = [...el.querySelectorAll('.node')].find(
            (node) =>
                node.querySelector('text')?.textContent === 'Fire Building'
        );
        unit?.dispatchEvent(new MouseEvent('click'));
        await settle();
        const panel = el.querySelector('sol-unit-details-panel');
        expect(panel?.textContent).toContain('Build a safe fire.');
    });
});
