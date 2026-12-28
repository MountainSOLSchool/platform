import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RequestState } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { ChangeCompletedUnitsRequest } from '@sol/ts/firebase/api-types';
import { delay, of } from 'rxjs';
import { MarkClassComponent } from './mark-class.component';

describe('MarkClassComponent', () => {
    const units = {
        fire: {
            id: 'fire',
            name: 'Fire',
            description: '',
            category: 'fire',
            isRepeatable: false,
            prereqUnitIds: [],
        },
    };
    /** What the server has, by student. */
    let stored: Record<string, Set<string>>;
    /** The connection drops: before the server hears, or after it has saved. */
    let drops: 'before' | 'after' | undefined;
    let fixture: ComponentFixture<MarkClassComponent>;
    const el = () => fixture.nativeElement as HTMLElement;

    const call = jest.fn((name: string, request: unknown) => {
        if (name === 'getCompletedUnits') {
            const { studentId } = request as { studentId: string };
            return of({
                completedUnits: [...stored[studentId]].map((unitId) => ({
                    type: 'regular',
                    unitId,
                })),
            });
        }
        const { changes } = request as ChangeCompletedUnitsRequest;
        if (drops === 'before') return of(RequestState.Error).pipe(delay(0));
        changes.forEach(({ studentId, add, remove }) => {
            add.forEach((id) => stored[studentId].add(id));
            remove.forEach((id) => stored[studentId].delete(id));
        });
        return of(
            drops === 'after' ? RequestState.Error : { applied: changes }
        ).pipe(delay(0));
    });

    const settle = async () => {
        fixture.detectChanges();
        // As a real answer does, these arrive a moment later.
        await new Promise((resolve) => setTimeout(resolve, 10));
        await fixture.whenStable();
        fixture.detectChanges();
    };
    const button = (label: string) =>
        [...el().querySelectorAll('button')].find(
            ({ textContent }) => textContent?.trim() === label
        );
    const press = async (label: string) => {
        button(label)?.click();
        await settle();
    };

    beforeEach(async () => {
        drops = undefined;
        stored = { juniper: new Set(), rowan: new Set() };
        TestBed.configureTestingModule({
            providers: [
                { provide: FirebaseFunctionsService, useValue: { call } },
            ],
        });
        fixture = TestBed.createComponent(MarkClassComponent);
        fixture.componentRef.setInput('title', 'Winter Scouts');
        fixture.componentRef.setInput('units', units);
        fixture.componentRef.setInput('unitIds', ['fire']);
        fixture.componentRef.setInput('students', [
            { id: 'juniper', name: 'Juniper' },
            { id: 'rowan', name: 'Rowan' },
        ]);
        await settle();
        await press('Mark everyone');
    });

    it('keeps Undo after an undo fails, so it can be tried again', async () => {
        await press('Save for 2 students');
        drops = 'before';
        await press('Undo');
        expect(el().querySelector('[role=alert]')?.textContent).toContain(
            "couldn't confirm that was undone"
        );
        expect(stored['rowan'].size).toBe(1);

        drops = undefined;
        await press('Undo');
        expect(stored).toEqual({ juniper: new Set(), rowan: new Set() });
        expect(el().textContent).toContain('Undone');
        expect(button('Undo')).toBeUndefined();
        expect(el().querySelector('[role=alert]')).toBeNull();
    });

    it('keeps the ticks when a save never reached the server', async () => {
        drops = 'before';
        await press('Save for 2 students');
        expect(el().querySelector('[role=alert]')?.textContent).toContain(
            "couldn't confirm that saved"
        );
        expect(button('Save for 2 students')).toBeDefined();
    });

    it('shows what did save when only the answer was lost', async () => {
        drops = 'after';
        await press('Save for 2 students');
        expect(el().textContent?.match(/Already learned/g)).toHaveLength(2);
        expect(button('Save')?.disabled).toBe(true);
    });

    describe('once the class has ended', () => {
        const classToFinish = { semesterId: 'winter2027', classId: 'scouts' };
        const finished = jest.fn();
        const lastRequest = () =>
            call.mock.lastCall?.[1] as ChangeCompletedUnitsRequest;

        beforeEach(async () => {
            finished.mockReset();
            fixture.componentInstance.finishedChange.subscribe((isFinished) => {
                finished(isFinished);
                fixture.componentRef.setInput('isFinished', isFinished);
            });
            fixture.componentRef.setInput('classToFinish', classToFinish);
            await settle();
        });

        it('is finished by saving, and undoing takes that back', async () => {
            await press('Save for 2 students');
            expect(lastRequest().markedClass).toEqual({
                ...classToFinish,
                isMarked: true,
            });
            expect(button('Nobody else learned these')).toBeUndefined();

            await press('Undo');
            expect(lastRequest().markedClass?.isMarked).toBe(false);
            expect(finished.mock.calls).toEqual([[true], [false]]);
        });

        it('is not finished while nobody has one of its units', async () => {
            fixture.componentRef.setInput('units', {
                ...units,
                knots: { ...units.fire, id: 'knots', name: 'Knots' },
            });
            fixture.componentRef.setInput('unitIds', ['fire', 'knots']);
            await settle();
            await press('Save for 2 students');
            expect(lastRequest().markedClass).toBeUndefined();
            expect(el().textContent).toContain('nobody has Knots yet');

            await press('Nobody else learned these');
            expect(lastRequest()).toEqual({
                changes: [],
                markedClass: { ...classToFinish, isMarked: true },
            });
            expect(finished).toHaveBeenCalledWith(true);
        });

        it('stays finished when a later change is undone', async () => {
            fixture.componentRef.setInput('isFinished', true);
            await settle();
            await press('Save for 2 students');
            await press('Undo');
            expect(lastRequest().markedClass).toBeUndefined();
            expect(finished).not.toHaveBeenCalled();
        });
    });

    it('says nothing about finishing before the class has ended', async () => {
        await press('Clear');
        expect(button('Nobody else learned these')).toBeUndefined();
        await press('Mark everyone');
        await press('Save for 2 students');
        expect(call.mock.lastCall?.[1]).not.toHaveProperty('markedClass');
    });
});
