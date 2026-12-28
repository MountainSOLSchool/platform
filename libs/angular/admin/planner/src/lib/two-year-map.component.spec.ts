import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RequestState } from '@sol/angular/request';
import { changePlan, type UnitPlan } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { UnitPlanRequest } from '@sol/ts/firebase/api-types';
import { delay, of, Subject } from 'rxjs';
import { TwoYearMapComponent } from './two-year-map.component';

describe('TwoYearMapComponent', () => {
    let fixture: ComponentFixture<TwoYearMapComponent>;
    let stored: UnitPlan;
    /** Saves the server is still working on, oldest first. */
    let saves: Array<(outcome: 'saved' | 'failed') => void>;

    const answers: Record<string, unknown> = {
        historicalSemesters: { activeSemesterId: 'winter2027' },
        classesBySemester: {},
        classes: { classes: [] },
        allCompletedUnits: { students: [] },
        fullUnitsAndPaths: {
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
                    name: 'Fire',
                    description: '',
                    category: 'fire',
                    isRepeatable: false,
                    prereqUnitIds: [],
                },
            },
        },
    };
    const call = (name: string, request?: UnitPlanRequest) => {
        if (name !== 'unitPlan') return of(answers[name]).pipe(delay(0));
        const change = request?.change;
        if (!change) return of({ plan: stored }).pipe(delay(0));
        const answer = new Subject<unknown>();
        saves.push((outcome) => {
            if (outcome === 'saved') stored = changePlan(stored, change);
            answer.next(
                outcome === 'saved' ? { plan: stored } : RequestState.Error
            );
            answer.complete();
        });
        return answer;
    };

    const settle = async () => {
        // Longer than the loading answers, which arrive in a few steps.
        for (let i = 0; i < 10; i++) {
            await new Promise((resolve) => setTimeout(resolve));
            fixture.detectChanges();
        }
    };
    /** The server finishes its oldest save. */
    const finish = async (outcome: 'saved' | 'failed') => {
        saves.shift()?.(outcome);
        await settle();
    };
    const el = () => fixture.nativeElement as HTMLElement;
    const squares = () => [
        ...el().querySelectorAll<HTMLButtonElement>('td button'),
    ];
    const press = (index: number) => {
        squares()[index].click();
        fixture.detectChanges();
    };
    const isPlanned = (index: number) =>
        squares()[index].getAttribute('aria-pressed') === 'true';

    beforeEach(async () => {
        stored = {};
        saves = [];
        TestBed.configureTestingModule({
            providers: [
                { provide: FirebaseFunctionsService, useValue: { call } },
            ],
        });
        fixture = TestBed.createComponent(TwoYearMapComponent);
        fixture.detectChanges();
        await settle();
    });

    it('sends quick presses one at a time, and keeps the last', async () => {
        press(0);
        press(0);
        await settle();
        expect(saves).toHaveLength(1);
        await finish('saved');
        expect(stored['spring2027']).toEqual(['fire']);
        // Already as the second press left it, though that isn't saved yet.
        expect(isPlanned(0)).toBe(false);
        await finish('saved');
        expect(stored['spring2027']).toEqual([]);
        expect(isPlanned(0)).toBe(false);
    });

    it('shows every press at once, while the first is still saving', async () => {
        press(0);
        press(1);
        await settle();
        expect([isPlanned(0), isPlanned(1)]).toEqual([true, true]);
        await finish('saved');
        expect([isPlanned(0), isPlanned(1)]).toEqual([true, true]);
    });

    it('ends on what was saved when one of several fails', async () => {
        press(0);
        press(1);
        await settle();
        await finish('failed');
        await finish('saved');
        expect([isPlanned(0), isPlanned(1)]).toEqual([false, true]);
        expect(el().querySelector('[role=alert]')?.textContent).toContain(
            'Spring 2027 is back as it was'
        );
    });
});
