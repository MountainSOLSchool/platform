import type { DraftChange } from '@sol/classes/domain';
import type {
    SemesterDraftsRequest,
    SemesterDraftsResponse,
} from '@sol/ts/firebase/api-types';
import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    setFirestoreDoc,
} from '../utils';

const semesterId = 'spring2027';
const FIRE = {
    id: 'fire',
    title: '',
    unitIds: ['fire'],
    teacherId: '',
    day: '',
    audience: '',
    isAgreed: false,
    isOut: false,
};
const DRAFT = { id: 'a', name: 'Draft 1', classes: [FIRE] };

// endpoint-access.spec.ts checks that only admins get in.
describe('semesterDrafts', () => {
    let idToken: string;
    const call = (data: object) =>
        callFunction<SemesterDraftsRequest, SemesterDraftsResponse>({
            functionName: 'semesterDrafts',
            data: data as SemesterDraftsRequest,
            idToken,
        });
    const change = (one: DraftChange | object | null) =>
        call({
            semesterIds: [semesterId, 'fall2027'],
            change: one && { semesterId, ...one },
        });
    const changeClass = (to: object) =>
        change({ type: 'changeClass', draftId: 'a', classId: 'fire', to });
    const saved = async () =>
        (await call({ semesterIds: [semesterId] })).data?.semesters[semesterId];

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        idToken = admin.idToken;
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
    });

    it('starts empty, and keeps each semester apart', async () => {
        expect(await saved()).toEqual({ drafts: [] });
        const { data } = await change({ type: 'add', draft: DRAFT });
        expect(data?.semesters).toEqual({
            spring2027: { drafts: [DRAFT] },
            fall2027: { drafts: [] },
        });
    });

    it('keeps the changes of two admins working at once', async () => {
        await change({ type: 'add', draft: DRAFT });
        await Promise.all([
            changeClass({ day: 'Thu' }),
            changeClass({ teacherId: 'ash' }),
            change({
                type: 'addClass',
                draftId: 'a',
                added: { ...FIRE, id: 'food' },
            }),
        ]);
        expect((await saved())?.drafts[0].classes).toEqual([
            { ...FIRE, day: 'Thu', teacherId: 'ash' },
            { ...FIRE, id: 'food' },
        ]);
    });

    it("says so when someone else deleted what's being changed", async () => {
        await change({ type: 'add', draft: DRAFT });
        await change({ type: 'pick', draftId: 'a', isPicked: true });
        expect((await saved())?.pickedId).toBe('a');
        await change({ type: 'delete', draftId: 'a' });
        expect(await saved()).toEqual({ drafts: [] });
        expect((await changeClass({ day: 'Thu' })).status).toBe(409);
    });

    it('refuses what it does not understand', async () => {
        await change({ type: 'add', draft: DRAFT });
        const statuses = (
            await Promise.all([
                call({ semesterIds: [] }),
                call({ semesterIds: ['sometime'] }),
                call({
                    semesterIds: [semesterId],
                    change: { semesterId: 'a/b', type: 'delete', draftId: 'a' },
                }),
                change(null),
                change({ type: 'burn', draftId: 'a' }),
                change({ type: 'add', draft: { id: 'b', name: 'B' } }),
                change({ type: 'add', draft: { ...DRAFT, id: 'b', x: 1 } }),
                change({ type: 'rename', draftId: 'a', name: ' ' }),
                changeClass({ day: 'Someday' }),
                changeClass({ title: 'x'.repeat(101) }),
                changeClass({ unitIds: ['fire', 'fire'] }),
                changeClass({ students: ['fern'] }),
                changeClass({ id: 'other' }),
            ])
        ).map(({ status }) => status);
        expect(statuses).toEqual(Array(13).fill(400));
        // The same draft twice.
        expect((await change({ type: 'add', draft: DRAFT })).status).toBe(409);
        expect(await saved()).toEqual({ drafts: [DRAFT] });
    });
});
