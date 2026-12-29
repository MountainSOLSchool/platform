import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RequestState } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    AskTeachersRequest,
    TeachingAnswer,
} from '@sol/ts/firebase/api-types';
import { delay, of } from 'rxjs';
import { AskTeachersComponent } from './ask-teachers.component';

describe('AskTeachersComponent', () => {
    let fixture: ComponentFixture<AskTeachersComponent>;
    let isOnline: boolean;
    let units: Array<string>;
    let answers: Record<string, TeachingAnswer>;
    let sent: Array<AskTeachersRequest>;

    const unit = (id: string, name: string) => ({
        id,
        name,
        prereqUnitIds: [],
    });
    const page: Record<string, unknown> = {
        historicalSemesters: { activeSemesterId: 'winter2027' },
        unitPlan: { plan: { spring2027: ['fire'] } },
        classes: { classes: [{ studentIds: ['s1', 's2'] }] },
        allCompletedUnits: {
            students: [
                { studentId: 's1', unitIds: ['knots'] },
                { studentId: 's2', unitIds: ['fire'] },
                { studentId: 'old', unitIds: ['knots'] },
            ],
        },
        allStudents: {
            students: [
                { id: 's1', first_name: 'Fern', last_name: 'Birch' },
                { id: 's2', first_name: 'Jay', last_name: 'Everglade' },
                { id: 'old', first_name: 'Wren', last_name: 'Alder' },
            ],
        },
        fullUnitsAndPaths: {
            paths: [
                {
                    id: 'ranger',
                    name: 'Ranger',
                    unitIds: ['fire', 'knots'],
                    electives: [],
                },
            ],
            units: {
                fire: unit('fire', 'Fire'),
                knots: unit('knots', 'Knots'),
            },
        },
    };
    const call = (name: string, request?: AskTeachersRequest) => {
        if (name !== 'askTeachers') return of(page[name]).pipe(delay(0));
        if (request?.units || request?.said) {
            if (!isOnline) return of(RequestState.Error).pipe(delay(0));
            sent.push(request);
            units = request.units ?? units;
            if (request.said) {
                const { teacherId, answer } = request.said;
                answers = { ...answers, [teacherId]: answer };
            }
        }
        const teachers = ['Ash', 'Cedar'].map((firstName) => ({
            id: firstName,
            firstName,
            lastName: '',
            ...(answers[firstName] && { answer: answers[firstName] }),
        }));
        return of({ units, teachers }).pipe(delay(0));
    };
    const settle = async () => {
        for (let i = 0; i < 10; i++) {
            await new Promise((resolve) => setTimeout(resolve));
            fixture.detectChanges();
        }
    };
    const el = () => fixture.nativeElement as HTMLElement;
    const press = async (words: string, within: Element = el()) => {
        [...within.querySelectorAll('button')]
            .find(({ textContent }) => textContent?.trim() === words)
            ?.click();
        await settle();
    };
    const check = async (index: number) => {
        el()
            .querySelectorAll<HTMLInputElement>('input[type=checkbox]')
            [index].click();
        await settle();
    };

    beforeEach(async () => {
        isOnline = true;
        units = [];
        answers = {};
        sent = [];
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: FirebaseFunctionsService, useValue: { call } },
            ],
        });
        fixture = TestBed.createComponent(AskTeachersComponent);
        fixture.detectChanges();
        await settle();
    });

    it('names the recent students who need each unit, and sends none', async () => {
        const [fire, knots] = [...el().querySelectorAll('.columns li')];
        expect(fire.textContent).toContain('Close to graduating: Fern Birch');
        expect(knots.textContent).toContain(
            'Close to graduating: Jay Everglade'
        );
        expect(el().textContent).not.toContain('Wren');

        await press('Save this list');
        expect(sent).toEqual([{ semesterId: 'spring2027', units: ['fire'] }]);
    });

    it('hides every student name for a shared screen', async () => {
        el().querySelector<HTMLElement>('button[role=switch]')?.click();
        await settle();
        const [fire] = [...el().querySelectorAll('.columns li')];
        expect(fire.textContent).toContain('1 student is close to graduating');
        expect(el().textContent).not.toMatch(/Fern|Jay/);
    });

    it('keeps what staff wrote when it fails to save, and saves it again', async () => {
        await press('Save this list');
        await press('Write down answer');
        await press('Yes');
        await press('Thu');
        isOnline = false;
        await press('Save answer');
        // Beside the answer, not far above it on a phone.
        expect(
            el().querySelector('sol-teacher-answer + [role=alert]')?.textContent
        ).toContain("didn't save");
        isOnline = true;
        await press('Save answer');
        expect(answers['Ash']).toEqual({
            replies: { fire: 'yes' },
            days: ['Thu'],
            idea: '',
        });
        expect(el().querySelector('[role=alert]')).toBeNull();
        expect(el().querySelector('sol-teacher-answer')).toBeNull();
        expect(el().textContent).toContain('Yes: Ash.');
        expect(el().textContent).toContain('1 of 2 has answered');
    });

    it('saving one answer keeps unsaved checkboxes and other answers', async () => {
        await press('Save this list');
        await check(1);
        await press('Write down answer');
        await press('Write down answer');
        const [ash, cedar] = [...el().querySelectorAll('sol-teacher-answer')];
        await press('No', cedar);
        await press('Yes', ash);
        await press('Save answer', ash);
        expect(el().textContent).toContain('2 units chosen. Not saved yet.');
        await press('Save answer');
        expect(answers['Cedar'].replies).toEqual({ fire: 'no' });
    });

    it('clears an answer', async () => {
        await press('Save this list');
        await press('Write down answer');
        await press('Yes');
        await press('Clear');
        await press('Save answer');
        expect(answers['Ash']).toEqual({ replies: {}, days: [], idea: '' });
    });
});
