import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RequestState } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { RosterStudent } from '@sol/ts/firebase/api-types';
import { of } from 'rxjs';
import { DashboardComponent } from './dashboard.component';
import { makeClass } from './make-class.test-helper';

const student = (change: Partial<RosterStudent> = {}): RosterStudent => ({
    id: 'ash',
    firstName: 'Ash',
    lastName: 'Cedar',
    age: 9,
    guardians: [],
    emergencyContacts: [],
    authorizedPickUp: [],
    codeWord: 'heron',
    additionalOptions: ['Late pickup'],
    allergies: 'Peanuts',
    hasLifeThreateningAllergies: true,
    medications: [],
    ...change,
});

/** A Tuesday class, and one on Thursdays. */
const CLASSES = [
    makeClass({ startDate: '2027-01-12T17:00Z', endDate: '2027-03-30T17:00Z' }),
    makeClass({
        id: 'creek',
        name: 'Creek Keepers',
        weekday: 'Th',
        startDate: '2027-01-14T17:00Z',
        endDate: '2027-04-01T17:00Z',
    }),
];

describe('DashboardComponent', () => {
    let answers: Record<string, unknown>;
    const call = jest.fn((name: string, _body?: unknown) =>
        of(answers[name.split('?')[0]])
    );

    const setUp = async (change: Record<string, unknown> = {}) => {
        answers = {
            historicalSemesters: {
                semesters: [
                    { id: 'winter', name: 'Winter 2027', archived: false },
                ],
                activeSemesterId: 'winter',
                otherEnrollableSemesterIds: [],
            },
            getClassesForAdmin: { classes: CLASSES },
            classRoster: { students: [student()] },
            'checks/getChecks': { checks: [], instructions: {} },
            adminEnrollments: [],
            'invitations/getSent': { sent: [], progress: [] },
            ...change,
        };
        TestBed.configureTestingModule({
            imports: [DashboardComponent],
            providers: [
                provideRouter([]),
                { provide: Dialog, useValue: { open: jest.fn() } },
                { provide: FirebaseFunctionsService, useValue: { call } },
            ],
        });
        const fixture = TestBed.createComponent(DashboardComponent);
        const settle = async () => {
            for (let i = 0; i < 3; i++) {
                fixture.detectChanges();
                await fixture.whenStable();
            }
        };
        await settle();
        const page: HTMLElement = fixture.nativeElement;
        const click = async (name: string) => {
            [...page.querySelectorAll('button')]
                .find((button) =>
                    (
                        button.getAttribute('aria-label') ??
                        button.textContent ??
                        ''
                    ).includes(name)
                )!
                .click();
            await settle();
        };
        const card = (title: string) =>
            [...page.querySelectorAll('section')].find(
                (section) => section.querySelector('h2')?.textContent === title
            )!;
        const titles = () =>
            [...page.querySelectorAll('h2')].map((h) => h.textContent);
        return { page, click, card, titles };
    };

    beforeEach(() => {
        call.mockClear();
        jest.useFakeTimers({
            doNotFake: ['nextTick', 'queueMicrotask', 'setTimeout'],
            now: new Date('2027-02-09T14:00:00Z'),
        });
    });
    afterEach(() => jest.useRealTimers());

    it("shows today's classes, and how many allergies to know about", async () => {
        const { page, card } = await setUp();
        expect(page.querySelector('h1')?.textContent).toBe(
            'Tuesday, February 9'
        );
        const today = card('Today').textContent;
        expect(today).toContain('Forest Explorers');
        expect(today).toMatch(/1 life-threatening\s+allergy/);
        expect(today).toContain('Late pickup: 1');
        expect(today).not.toContain('Creek Keepers');
    });

    it('names nobody until the roster is opened', async () => {
        const { card, click } = await setUp();
        expect(card('Today').textContent).not.toContain('Cedar');
        expect(card('Today').textContent).not.toContain('Peanuts');
        await click('Roster for Forest Explorers');
        expect(card('Today').textContent).toContain('Cedar, Ash');
        expect(card('Today').textContent).toContain('Peanuts');
    });

    it("loads another day's roster only when it's opened", async () => {
        const { click } = await setUp();
        const rosters = () =>
            call.mock.calls
                .map(([name]) => name)
                .filter((name) => name.startsWith('classRoster'));
        expect(rosters()).toEqual([
            'classRoster?classId=forest&semesterId=winter',
        ]);
        await click('Creek Keepers');
        expect(rosters()).toHaveLength(2);
    });

    it("says so when it couldn't check for allergies", async () => {
        const { card } = await setUp({ classRoster: RequestState.Error });
        expect(card('Today').textContent).toContain("couldn't load the roster");
    });

    it("doesn't say all is well when the checks didn't load", async () => {
        const { card } = await setUp({
            'checks/getChecks': RequestState.Error,
        });
        const { textContent } = card('Needs attention');
        expect(textContent).toContain("couldn't load the checks");
        expect(textContent).not.toContain('Nothing needs attention');
    });

    it('says when nothing needs attention', async () => {
        const { card } = await setUp();
        expect(card('Needs attention').textContent).toContain(
            'Nothing needs attention.'
        );
    });

    it('puts sign-ups first between semesters', async () => {
        const { titles, card } = await setUp({
            getClassesForAdmin: {
                classes: [
                    makeClass({
                        // A Monday, for a class on Tuesdays.
                        startDate: '2027-03-01T17:00Z',
                        endDate: '2027-05-18T17:00Z',
                    }),
                ],
            },
        });
        expect(titles()).toEqual([
            'Needs attention',
            'Reaching families',
            'How full classes are',
            'Today',
            'New enrollments',
        ]);
        expect(card('Today').textContent).toMatch(
            /Forest Explorers starts\s+Tuesday, March 2/
        );
    });

    it('shows what to do to reach families, and saves who does it', async () => {
        const { card, click, page } = await setUp({
            'invitations/saveProgress': { isDone: true },
        });
        const text = () => card('Reaching families').textContent;
        expect(text()).toContain('Open summer sign-ups');
        await click('Choose who does it: Open summer sign-ups');
        const who = page.querySelector<HTMLInputElement>('form input')!;
        who.value = 'Robin';
        who.dispatchEvent(new Event('input'));
        await click('Save');
        expect(call).toHaveBeenCalledWith('invitations/saveProgress', {
            taskId: 'open-summer-2027',
            who: 'Robin',
            isDone: false,
        });
        expect(text()).toContain('Who: Robin');
    });

    it("doesn't guess what's done when that didn't load", async () => {
        const { card } = await setUp({
            'invitations/getSent': RequestState.Error,
        });
        const { textContent } = card('Reaching families');
        expect(textContent).toContain("couldn't load what's been done");
        expect(textContent).not.toContain('Open summer sign-ups');
    });

    it('offers another try when classes fail, and uses it', async () => {
        const { card, click } = await setUp({
            getClassesForAdmin: RequestState.Error,
        });
        expect(card('Today').textContent).toContain(
            "couldn't load the classes"
        );
        answers['getClassesForAdmin'] = { classes: CLASSES };
        await click('Try again');
        expect(card('Today').textContent).toContain('Forest Explorers');
    });
});
