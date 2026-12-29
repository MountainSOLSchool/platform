import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RequestState } from '@sol/angular/request';
import { SolToastService } from '@sol/angular/toast';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { PastFamily } from '@sol/ts/firebase/api-types';
import { from, of } from 'rxjs';
import { InviteFamiliesComponent } from './invite-families.component';
import { makeClass } from './make-class.test-helper';

const contact = (
    name: string,
    email: string,
    change: Partial<PastFamily> = {}
): PastFamily => ({
    name,
    email,
    students: ['Ash'],
    reason: 'semester',
    semesterId: 'fall',
    fits: ['a'],
    neededClassIds: [],
    isLeftOut: false,
    ...change,
});
const starting = {
    startDate: '2027-01-04T17:00Z',
    endDate: '2027-03-05T17:00Z',
};

describe('InviteFamiliesComponent', () => {
    let answers: Record<string, unknown>;
    const call = jest.fn((name: string, _body?: unknown) =>
        // Saving takes a moment, as it does for real.
        /leaveOut|markSent/.test(name)
            ? from(
                  new Promise((resolve) =>
                      setTimeout(() => resolve(answers[name]))
                  )
              )
            : of(answers[name])
    );
    const writeText = jest.fn(async (_text: string) => undefined);
    const add = jest.fn();

    const setUp = async (
        change: Record<string, unknown> = {},
        query: Record<string, string> = {}
    ) => {
        answers = {
            historicalSemesters: {
                semesters: [
                    { id: 'winter', name: 'Winter 2027', archived: false },
                    { id: 'fall', name: 'Fall 2026', archived: false },
                ],
                otherEnrollableSemesterIds: [],
            },
            getClassesForAdmin: {
                classes: [
                    makeClass({ ...starting, name: 'Trees', enrolledCount: 0 }),
                    makeClass({ ...starting, id: 'b', name: 'Scouts' }),
                    makeClass({
                        ...starting,
                        id: 'c',
                        name: 'Paused Class',
                        enrolledCount: 0,
                        pausedForEnrollment: true,
                    }),
                ],
            },
            'invitations/getInvitation': {
                families: [
                    contact('Dana Cedar', 'dana@test.com'),
                    contact('', 'lee@test.com'),
                ],
                mailingAddress: '1 School Road',
            },
            'invitations/getSent': { sent: [] },
            'invitations/leaveOut': { isDone: true },
            'invitations/markSent': { isDone: true },
            ...change,
        };
        Object.assign(navigator, { clipboard: { writeText } });
        TestBed.configureTestingModule({
            imports: [InviteFamiliesComponent],
            providers: [
                {
                    provide: ActivatedRoute,
                    useValue: {
                        queryParamMap: of(convertToParamMap(query)),
                        paramMap: of(
                            convertToParamMap({ semesterId: 'winter' })
                        ),
                    },
                },
                { provide: FirebaseFunctionsService, useValue: { call } },
                { provide: SolToastService, useValue: { add } },
            ],
        });
        const fixture = TestBed.createComponent(InviteFamiliesComponent);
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
            await new Promise((resolve) => setTimeout(resolve, 5));
            await settle();
        };
        return { page, click };
    };

    beforeEach(() => {
        jest.clearAllMocks();
        jest.useFakeTimers({
            doNotFake: ['nextTick', 'queueMicrotask', 'setTimeout'],
            now: new Date('2026-12-28T14:00:00Z'),
        });
    });
    afterEach(() => jest.useRealTimers());

    it('invites families only to classes that need them', async () => {
        const { page, click } = await setUp();
        expect(page.textContent).toContain('2 families');
        await click('Copy email');
        const [[email]] = writeText.mock.calls;
        expect(email).toContain('Trees');
        expect(email).not.toContain('Scouts');
        expect(email).not.toContain('Paused Class');
    });

    it('copies addresses for Bcc', async () => {
        const { click } = await setUp();
        await click('Copy everyone');
        expect(writeText).toHaveBeenCalledWith(
            'Dana Cedar <dana@test.com>, lee@test.com'
        );
    });

    it('groups families by why they are included', async () => {
        const { page, click } = await setUp({
            'invitations/getInvitation': {
                families: [
                    contact('Lee Ash', 'lee@test.com', {
                        reason: 'closeToFinishing',
                        semesterId: undefined,
                    }),
                    contact('Dana Cedar', 'dana@test.com'),
                    contact('Kim Dell', 'kim@test.com', {
                        semesterId: undefined,
                    }),
                    contact('Jo Fern', 'jo@test.com', {
                        reason: 'gradeUnknown',
                        fits: [],
                    }),
                    contact('Ray Grove', 'ray@test.com', {
                        reason: 'noFit',
                        fits: [],
                    }),
                ],
                mailingAddress: '',
            },
        });
        expect(
            [...page.querySelectorAll('summary')].map((summary) =>
                summary.textContent?.trim()
            )
        ).toEqual([
            'Close to finishing a path (1)',
            'In a Fall 2026 class (1)',
            'Enrolled in the past year (1)',
            'Grade not known (1)',
            'No child in the right grade (1)',
        ]);
        expect(page.textContent).toContain('4 families');
        await click('Copy everyone');
        expect(writeText.mock.lastCall![0]).not.toContain('ray@test.com');
        await click('Copy addresses: In a Fall 2026 class');
        expect(writeText).toHaveBeenLastCalledWith(
            'Dana Cedar <dana@test.com>'
        );
        await click('Copy addresses: No child in the right grade');
        expect(writeText).toHaveBeenLastCalledWith('Ray Grove <ray@test.com>');
    });

    it('says which classes fit when there is more than one', async () => {
        const { page } = await setUp(
            {
                'invitations/getInvitation': {
                    families: [
                        contact('Lee Ash', 'lee@test.com', {
                            fits: ['trees', 'b'],
                            neededClassIds: ['b'],
                        }),
                    ],
                    mailingAddress: '',
                },
                getClassesForAdmin: {
                    classes: [
                        makeClass({ ...starting, id: 'trees', name: 'Trees' }),
                        makeClass({ ...starting, id: 'b', name: 'Scouts' }),
                        makeClass({ ...starting, id: 'c', name: 'Forts' }),
                    ],
                },
            },
            { from: 'fall' }
        );
        expect(page.textContent).toContain(
            'Fits Scouts and Trees. Needs a unit from Scouts.'
        );
    });

    it('keeps a name with a comma in one piece', async () => {
        const { click } = await setUp({
            'invitations/getInvitation': {
                families: [contact('Dana Cedar, MD', 'dana@test.com')],
                mailingAddress: '',
            },
        });
        await click('Copy everyone');
        expect(writeText).toHaveBeenCalledWith(
            '"Dana Cedar, MD" <dana@test.com>'
        );
    });

    it('leaves out a family that asked, and can undo it', async () => {
        const { page, click } = await setUp();
        await click("Don't invite Dana Cedar");
        expect(call).toHaveBeenCalledWith('invitations/leaveOut', {
            email: 'dana@test.com',
            isLeftOut: true,
        });
        expect(page.textContent).toContain('1 family');
        await click('Copy everyone');
        expect(writeText).toHaveBeenLastCalledWith('lee@test.com');
        await click('Invite Dana Cedar again');
        expect(page.textContent).toContain('2 families');
    });

    it('keeps a family invited when leaving them out failed', async () => {
        const { page, click } = await setUp({
            'invitations/leaveOut': RequestState.Error,
        });
        await click("Don't invite Dana Cedar");
        expect(page.textContent).toContain('2 families');
        expect(add).toHaveBeenCalledWith(
            expect.objectContaining({ severity: 'error' })
        );
    });

    it('remembers it was sent, and can undo it', async () => {
        const { page, click } = await setUp();
        await click('Mark as sent');
        expect(call).toHaveBeenCalledWith('invitations/markSent', {
            semesterId: 'winter',
            families: 2,
            isSent: true,
        });
        expect(page.textContent).toContain('Sent Dec 28 to 2 families');
        await click('Undo');
        expect(page.textContent).toContain('Mark as sent');
    });

    it("invites one semester's families to all of the next", async () => {
        const { page, click } = await setUp({}, { from: 'fall' });
        expect(call).toHaveBeenCalledWith('invitations/getInvitation', {
            semesterId: 'winter',
            fromSemesterId: 'fall',
            classIds: expect.arrayContaining(['b']),
        });
        expect(page.textContent).toMatch(/2 families\s+from\s+Fall 2026/);
        await click('Copy email');
        const [[email]] = writeText.mock.calls;
        expect(email).toContain('Winter 2027 sign-ups are open!');
        expect(email).toContain('Trees');
        expect(email).toContain('Scouts');
        expect(email).not.toContain('Paused Class');
        await click('Mark as sent');
        expect(call).toHaveBeenLastCalledWith('invitations/markSent', {
            semesterId: 'winter',
            fromSemesterId: 'fall',
            families: 2,
            isSent: true,
        });
    });

    it('says when no class needs children', async () => {
        const { page } = await setUp({ getClassesForAdmin: { classes: [] } });
        expect(page.textContent).toContain('No Winter 2027 classes need more');
    });

    it('offers another try when it fails', async () => {
        const { page } = await setUp({
            'invitations/getInvitation': RequestState.Error,
        });
        expect(page.querySelector('[role=alert]')).toBeTruthy();
        expect(page.textContent).toContain('Try again');
    });
});
