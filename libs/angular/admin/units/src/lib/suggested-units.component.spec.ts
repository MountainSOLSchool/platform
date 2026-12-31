import { rxResource } from '@angular/core/rxjs-interop';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { RequestState } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { delay, of } from 'rxjs';
import { CURRICULUM } from './curriculum.test-helper';
import type { AllClasses } from './past-classes-loader';
import { SuggestedUnitsComponent } from './suggested-units.component';

describe('SuggestedUnitsComponent', () => {
    /** Who is in the class now, which can change while the page is open. */
    let studentIds: Array<string>;
    let isRefusing: boolean;
    let fixture: ComponentFixture<SuggestedUnitsComponent>;
    const learnedChange = jest.fn();
    const call = jest.fn((..._: [name: string, request: unknown]) =>
        of(isRefusing ? RequestState.Error : { success: true }).pipe(delay(0))
    );
    const el = () => fixture.nativeElement as HTMLElement;

    const allClasses = (): AllClasses => ({
        semesters: [{ id: 'summer2026', name: 'Summer 2026' }],
        classes: [
            {
                id: 'cooking',
                semesterId: 'summer2026',
                name: 'Camp Cooking',
                description: '',
                startDate: '',
                endDate: '2026-07-02T16:00:00.000Z',
                studentIds,
                unitIds: ['cookfires'],
                teachesNoUnits: false,
                hasOwnTopics: false,
                notLearned: {},
            },
        ],
    });
    const settle = async () => {
        for (let i = 0; i < 3; i++) {
            fixture.detectChanges();
            await new Promise((resolve) => setTimeout(resolve, 5));
        }
        fixture.detectChanges();
    };
    const press = async (label: string) => {
        [...el().querySelectorAll('button')]
            .find(({ textContent }) => textContent?.trim() === label)
            ?.click();
        await settle();
    };

    beforeEach(async () => {
        studentIds = ['juniper'];
        isRefusing = false;
        call.mockClear();
        learnedChange.mockReset();
        TestBed.configureTestingModule({
            providers: [
                { provide: FirebaseFunctionsService, useValue: { call } },
            ],
        });
        const all = TestBed.runInInjectionContext(() =>
            rxResource({ stream: () => of(allClasses()) })
        );
        fixture = TestBed.createComponent(SuggestedUnitsComponent);
        fixture.componentRef.setInput('studentId', 'juniper');
        fixture.componentRef.setInput('learned', []);
        fixture.componentRef.setInput('units', CURRICULUM.units);
        fixture.componentRef.setInput('all', all);
        fixture.componentInstance.learnedChange.subscribe(learnedChange);
        await settle();
    });

    it('stops suggesting a unit the student did not learn, until undone', async () => {
        expect(el().textContent).toContain('Camp Cooking, Summer 2026');
        await press("Didn't learn it");
        expect(call).toHaveBeenLastCalledWith('setUnitsNotLearned', {
            studentId: 'juniper',
            unitId: 'cookfires',
            classes: [{ semesterId: 'summer2026', classId: 'cooking' }],
            isNotLearned: true,
        });
        expect(el().querySelectorAll('li')).toHaveLength(0);

        await press('Undo');
        expect(el().querySelectorAll('li')).toHaveLength(1);
        expect(learnedChange).not.toHaveBeenCalled();
    });

    it('explains a save that was refused, and shows the class as it is now', async () => {
        isRefusing = true;
        studentIds = [];
        await press("Didn't learn it");
        expect(el().querySelector('[role=alert]')?.textContent).toContain(
            'The class may have changed'
        );
        expect(el().querySelectorAll('li')).toHaveLength(0);
    });

    it('keeps the unit listed when only the save failed', async () => {
        isRefusing = true;
        await press('Learned it');
        expect(el().querySelector('[role=alert]')).not.toBeNull();
        expect(el().querySelectorAll('li')).toHaveLength(1);
        expect(learnedChange).not.toHaveBeenCalled();
    });
});
