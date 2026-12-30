import { webcrypto } from 'node:crypto';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { RequestState } from '@sol/angular/request';
import { changeDrafts, type SemesterDrafts } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    MakeDraftClassesRequest,
    SemesterDraftsRequest,
} from '@sol/ts/firebase/api-types';
import { provideRouter } from '@angular/router';
import { delay, of } from 'rxjs';
import { SemesterDraftComponent } from './semester-draft.component';

describe('SemesterDraftComponent', () => {
    let fixture: ComponentFixture<SemesterDraftComponent>;
    let isOnline: boolean;
    let stored: Record<string, SemesterDrafts>;
    let sent: Array<SemesterDraftsRequest>;
    let asked: Array<MakeDraftClassesRequest>;
    let existing: Array<object>;
    /** Whether the answer gets back after classes are made. */
    let isAnswered: boolean;

    const unit = (id: string, name: string) => ({
        id,
        name,
        prereqUnitIds: [],
    });
    const page: Record<string, unknown> = {
        historicalSemesters: {
            activeSemesterId: 'winter2027',
            semesters: [{ id: 'winter2027' }, { id: 'spring2027' }],
        },
        unitPlan: { plan: { spring2027: ['fire'], summer2027: ['knots'] } },
        classes: { classes: [{ studentIds: ['s1', 's2'] }] },
        allCompletedUnits: {
            students: [
                { studentId: 's1', unitIds: ['knots'] },
                { studentId: 's2', unitIds: ['fire'] },
            ],
        },
        allStudents: {
            students: [
                { id: 's1', first_name: 'Fern', last_name: 'Birch' },
                { id: 's2', first_name: 'Jay', last_name: 'Everglade' },
            ],
        },
        askTeachers: {
            units: ['fire'],
            teachers: [
                {
                    id: 'ash',
                    firstName: 'Ash',
                    lastName: '',
                    answer: {
                        replies: { fire: 'yes' },
                        days: ['Thu'],
                        idea: '',
                    },
                },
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
    const makeClasses = (request: MakeDraftClassesRequest) => {
        asked.push(request);
        const semester = stored[request.semesterId];
        const made = {
            ...semester,
            drafts: semester.drafts.map((draft) => ({
                ...draft,
                classes: draft.classes.map((one) =>
                    draft.id === request.draftId &&
                    request.classes.some(({ id }) => id === one.id)
                        ? { ...one, madeId: `made-${asked.length}` }
                        : one
                ),
            })),
        };
        stored = { ...stored, [request.semesterId]: made };
        return of(isAnswered ? { semester: made } : RequestState.Error).pipe(
            delay(0)
        );
    };
    const call = (name: string, body?: unknown) => {
        if (name === 'makeDraftClasses') {
            return makeClasses(body as MakeDraftClassesRequest);
        }
        if (name === 'getClassesForAdmin') {
            return of({ classes: existing }).pipe(delay(0));
        }
        const request = body as SemesterDraftsRequest | undefined;
        if (name !== 'semesterDrafts') return of(page[name]).pipe(delay(0));
        if (request?.change) {
            const { semesterId, ...change } = request.change;
            const changed =
                isOnline &&
                changeDrafts(stored[semesterId] ?? { drafts: [] }, change);
            if (!changed) return of(RequestState.Error).pipe(delay(0));
            sent.push(request);
            stored = { ...stored, [semesterId]: changed };
        }
        return of({
            semesters: Object.fromEntries(
                (request?.semesterIds ?? []).map((id) => [
                    id,
                    stored[id] ?? { drafts: [] },
                ])
            ),
        }).pipe(delay(0));
    };
    const settle = async () => {
        for (let i = 0; i < 12; i++) {
            await new Promise((resolve) => setTimeout(resolve));
            fixture.detectChanges();
        }
    };
    const el = () => fixture.nativeElement as HTMLElement;
    const text = () => (el().textContent ?? '').replace(/\s+/g, ' ');
    const press = async (words: string) => {
        const button = [...el().querySelectorAll('button')].find(
            ({ textContent }) => textContent?.trim() === words
        );
        if (!button) throw new Error(`No button says ${words}`);
        button.click();
        await settle();
    };
    const spring = () => stored['spring2027'];

    beforeEach(async () => {
        Object.defineProperty(globalThis, 'crypto', {
            value: webcrypto,
            configurable: true,
        });
        isOnline = true;
        stored = {};
        sent = [];
        asked = [];
        existing = [];
        isAnswered = true;
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: FirebaseFunctionsService, useValue: { call } },
            ],
        });
        fixture = TestBed.createComponent(SemesterDraftComponent);
        fixture.detectChanges();
        await settle();
    });

    it('starts from the map and what teachers said, and sends no names', async () => {
        await press('Start a draft');
        expect(spring().drafts[0]).toMatchObject({
            name: 'Draft 1',
            classes: [{ unitIds: ['fire'], teacherId: 'ash', day: 'Thu' }],
        });
        expect(text()).toContain('Ash said yes');
        expect(text()).toContain('1 student could graduate');
        expect(text()).toContain('Close to graduating: Fern Birch');
        expect(text()).toContain('Jay Everglade (Ranger) needs Knots');
        expect(JSON.stringify(sent)).not.toMatch(/Fern|Birch|s1/);
    });

    it("counts a student who'd only have a give-back left, and says so", async () => {
        const { paths, units } = page['fullUnitsAndPaths'] as {
            paths: Array<{ unitIds: Array<string> }>;
            units: object;
        };
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                {
                    provide: FirebaseFunctionsService,
                    useValue: {
                        call: (
                            name: string,
                            request?: SemesterDraftsRequest
                        ) =>
                            name === 'fullUnitsAndPaths'
                                ? of({
                                      paths: paths.map((path) => ({
                                          ...path,
                                          unitIds: [...path.unitIds, 'give'],
                                      })),
                                      units: {
                                          ...units,
                                          give: {
                                              ...unit('give', 'Give'),
                                              isRepeatable: true,
                                          },
                                      },
                                  }).pipe(delay(0))
                                : call(name, request),
                    },
                },
            ],
        });
        fixture = TestBed.createComponent(SemesterDraftComponent);
        fixture.detectChanges();
        await settle();
        await press('Start a draft');
        expect(text()).toContain('1 student could graduate');
        expect(text()).toMatch(/Fern Birch Still needs a give-back/);
        expect(text()).toContain('needs Knots and a give-back');
        expect(text()).toContain('1 more could graduate');
        el().querySelector<HTMLElement>('button[role=switch]')?.click();
        await settle();
        expect(text()).toContain('1 still needs a give-back');
    });

    it('hides every student name for a shared screen', async () => {
        await press('Start a draft');
        el().querySelector<HTMLElement>('button[role=switch]')?.click();
        await settle();
        expect(text()).toContain('Close to graduating: 1 student');
        expect(text()).not.toMatch(/Fern|Jay/);
    });

    it('adds a class, and brings one back as it was', async () => {
        await press('Start a draft');
        await press('Add');
        expect(text()).toContain('2 students could graduate');
        await press('Agree');
        await press('Take out');
        expect(text()).toContain('1 class in the draft, 0 agreed');
        await press('Add');
        expect(spring().drafts[0].classes[0]).toMatchObject({
            teacherId: 'ash',
            day: 'Thu',
            isOut: false,
            isAgreed: true,
        });
    });

    it('keeps drafts apart, and says which one staff are going with', async () => {
        await press('Start a draft');
        await press('Go with this draft');
        await press('Copy');
        await press('Take out');
        expect(spring().drafts.map(({ name }) => name)).toEqual([
            'Draft 1',
            'Draft 1 copy',
        ]);
        expect(spring().drafts[0].classes[0].isOut).toBe(false);
        expect(text()).toContain('Draft 1 (our pick)');

        await press('Delete');
        expect(spring().drafts).toHaveLength(2);
        await press('Delete it');
        expect(spring().drafts.map(({ name }) => name)).toEqual(['Draft 1']);
        expect(text()).toContain("We're going with this one");
    });

    it('moves students forward on the planning table, in the same draft', async () => {
        await press('Start a draft');
        await press('Planning table');
        const tiles = () =>
            [...el().querySelectorAll('.tiles li')].map(({ textContent }) =>
                (textContent ?? '').replace(/\s+/g, ' ').trim()
            );
        const toggle = async (index: number) => {
            el()
                .querySelectorAll<HTMLInputElement>('input[type=checkbox]')
                [index].click();
            await settle();
        };
        expect(tiles()).toEqual([
            expect.stringMatching(/^Fern Birch.*Could graduate$/),
            expect.stringMatching(/^Jay Ever.*draft yet ?Still needs Knots$/),
        ]);
        await toggle(1);
        expect(tiles()[1]).toContain('Could graduate');
        expect(spring().drafts[0].classes).toHaveLength(2);
        await toggle(0);
        expect(spring().drafts[0].classes[0].isOut).toBe(true);
        expect(tiles()[0]).toContain('Nothing in this draft yet');

        el().querySelector<HTMLElement>('button[role=switch]')?.click();
        await settle();
        expect(text()).not.toMatch(/Fern|Jay/);
    });

    it('looks ahead from the semesters before it, and says so', async () => {
        await press('Summer 2027');
        expect(text()).toContain('need in spring 2027.');
        await press('Start a draft');
        // Fern learned Fire in spring, so only Jay is left.
        expect(text()).toContain('1 student might graduate');
        expect(text()).not.toContain('Fern');
        expect(spring()).toBeUndefined();
    });

    it('goes back to what was saved when a change fails', async () => {
        await press('Start a draft');
        isOnline = false;
        await press('Agree');
        expect(text()).toContain("That didn't save");
        expect(text()).toContain('1 class in the draft, 0 agreed');
        isOnline = true;
        await press('Agree');
        expect(text()).toContain('1 class in the draft, 1 agreed');
        expect(el().querySelector('[role=alert]')).toBeNull();
    });

    it('shows the latest when someone else deleted the draft', async () => {
        await press('Start a draft');
        stored = {};
        await press('Agree');
        expect(text()).toContain("That didn't save");
        expect(text()).toContain('No draft for spring 2027 yet');
    });

    const checkboxes = () => [
        ...el().querySelectorAll<HTMLInputElement>(
            'sol-make-classes input[type=checkbox]'
        ),
    ];

    it('makes agreed classes from the picked draft, after asking', async () => {
        await press('Start a draft');
        await press('Agree');
        expect(text()).not.toContain('Make draft classes');
        await press('Go with this draft');
        await press('Add');
        expect(text()).toContain('1 agreed class is ready to make.');
        await press('Make draft classes');
        expect(text()).toContain('FireThursday · Ash · Grades 2 to 12 until');
        expect(text()).toContain('Not agreed yet, so not listed: Knots');
        expect(text()).not.toContain('to your list of semesters');
        expect(asked).toEqual([]);

        const [{ id, classes }] = spring().drafts;
        await press('Make 1 class');
        expect(asked).toEqual([
            {
                semesterId: 'spring2027',
                draftId: id,
                classes: [{ id: classes[0].id, name: 'Fire' }],
            },
        ]);
        expect(text()).toContain('1 is a class now.');
        expect(el().querySelector('.made a')?.getAttribute('href')).toBe(
            '/admin/classes/management/edit/made-1?semesterId=spring2027'
        );
        expect(text()).not.toContain('Make draft classes');

        await press('Take out');
        expect(text()).toContain('Already made into a class.');
        await press('Copy');
        expect(spring().drafts[1].classes[0].madeId).toBe('made-1');
    });

    it("won't make a class the semester seems to have unless asked", async () => {
        existing = [{ id: 'x', name: 'Fire Fun', unitIds: ['fire'] }];
        await press('Start a draft');
        await press('Agree');
        await press('Go with this draft');
        await press('Make draft classes');
        expect(text()).toContain('Fire Fun already teaches this.');
        expect(checkboxes().map(({ checked }) => checked)).toEqual([false]);
        checkboxes()[0].click();
        await settle();
        await press('Make 1 class');
        expect(asked).toHaveLength(1);
    });

    it('says when it would add the semester', async () => {
        await press('Summer 2027');
        await press('Start a draft');
        await press('Agree');
        await press('Go with this draft');
        await press('Make draft classes');
        expect(text()).toContain(
            'This also adds summer 2027 to your list of semesters.'
        );
    });

    it('shows what was made when the answer never comes back', async () => {
        isAnswered = false;
        await press('Start a draft');
        await press('Agree');
        await press('Go with this draft');
        await press('Make draft classes');
        await press('Make 1 class');
        expect(text()).toContain("We couldn't tell if that worked.");
        expect(text()).toContain('1 is a class now.');
        expect(text()).not.toContain('Make draft classes');
    });
});
