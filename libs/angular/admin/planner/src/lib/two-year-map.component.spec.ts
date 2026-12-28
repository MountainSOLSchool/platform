import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RequestState } from '@sol/angular/request';
import { changePlan, type UnitPlan } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { UnitPlanRequest } from '@sol/ts/firebase/api-types';
import { defer, delay, map, of, timer } from 'rxjs';
import { TwoYearMapComponent } from './two-year-map.component';

describe('TwoYearMapComponent', () => {
    let fixture: ComponentFixture<TwoYearMapComponent>;
    let stored: UnitPlan;
    /** How long each save takes, in turn, and whether it fails. */
    let saves: Array<{ ms: number; fails?: boolean }>;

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
        return defer(() => {
            const { ms, fails } = saves.shift() ?? { ms: 0 };
            return timer(ms).pipe(
                map(() => {
                    if (fails) return RequestState.Error;
                    stored = changePlan(stored, change);
                    return { plan: stored };
                })
            );
        });
    };

    const settle = async (ms = 60) => {
        await new Promise((resolve) => setTimeout(resolve, ms));
        fixture.detectChanges();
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

    it('keeps the last of two quick presses, even when the first is slow', async () => {
        saves = [{ ms: 30 }, { ms: 0 }];
        press(0);
        press(0);
        expect(isPlanned(0)).toBe(false);
        await settle();
        expect(isPlanned(0)).toBe(false);
        expect(stored['spring2027']).toEqual([]);
    });

    it('shows every press at once, while the first is still saving', async () => {
        saves = [{ ms: 20 }, { ms: 40 }];
        press(0);
        press(1);
        await settle(30);
        expect([isPlanned(0), isPlanned(1)]).toEqual([true, true]);
    });

    it('ends on what was saved when one of several fails', async () => {
        saves = [{ ms: 10, fails: true }, { ms: 0 }];
        press(0);
        press(1);
        await settle();
        expect([isPlanned(0), isPlanned(1)]).toEqual([false, true]);
        expect(el().querySelector('[role=alert]')?.textContent).toContain(
            'Spring 2027 is back as it was'
        );
    });
});
