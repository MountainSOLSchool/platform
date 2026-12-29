import type {
    AskTeachersRequest,
    AskTeachersResponse,
    TeacherAnswerRequest,
    TeacherAnswerResponse,
} from '@sol/ts/firebase/api-types';
import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    listFirestoreDocs,
    setFirestoreDoc,
} from '../utils';

const semesterId = 'spring2027';
const FIRE = { unitId: 'fire', helps: 10, close: 4 };
const FOOD = { unitId: 'food', helps: 3, close: 0 };
const ANSWER = {
    replies: { fire: 'yes' as const },
    days: ['Thu' as const, 'Mon' as const],
    idea: ' Map-making ',
};

describe('asking teachers', () => {
    let idToken: string;
    const ask = async (data: unknown) =>
        callFunction<AskTeachersRequest, AskTeachersResponse>({
            functionName: 'askTeachers',
            data: data as AskTeachersRequest,
            idToken,
        });
    /** Signed out, as a teacher is. */
    const open = (data: unknown) =>
        callFunction<TeacherAnswerRequest, TeacherAnswerResponse>({
            functionName: 'teacherAnswer',
            data: data as TeacherAnswerRequest,
        });
    const linkOf = async (firstName: string) => {
        const { data } = await ask({ semesterId });
        const teacher = data?.teachers.find(
            (teacher) => teacher.firstName === firstName
        );
        return teacher?.linkId ?? '';
    };

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        idToken = admin.idToken;
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        for (const [id, first_name, archived] of [
            ['b', 'Birch', false],
            ['a', 'Ash', false],
            ['c', 'Cedar', true],
        ] as const) {
            await setFirestoreDoc('teachers', id, {
                first_name,
                last_name: 'Teacher',
                email: `${id}@test.com`,
                archived,
            });
        }
    });

    it('makes no links until staff ask', async () => {
        expect((await ask({ semesterId })).data).toEqual({
            units: [],
            teachers: [],
        });
        expect(await listFirestoreDocs('teacher_links')).toHaveLength(0);
    });

    it('gives each current teacher one link, however many admins ask', async () => {
        await Promise.all([
            ask({ semesterId, units: [FIRE] }),
            ask({ semesterId, units: [FIRE] }),
        ]);
        const { data } = await ask({ semesterId, units: [FIRE, FOOD] });
        expect(data?.units).toEqual([FIRE, FOOD]);
        expect(data?.teachers.map(({ firstName }) => firstName)).toEqual([
            'Ash',
            'Birch',
        ]);
        expect(await listFirestoreDocs('teacher_links')).toHaveLength(2);
    });

    it("keeps a teacher's answer, and shows it only to them and staff", async () => {
        await ask({ semesterId, units: [FIRE, FOOD] });
        const linkId = await linkOf('Ash');
        expect((await open({ linkId })).data).toEqual({
            firstName: 'Ash',
            semesterId,
            units: [FIRE, FOOD],
        });

        expect((await open({ linkId, answer: ANSWER })).status).toBe(200);
        const saved = { ...ANSWER, days: ['Mon', 'Thu'], idea: 'Map-making' };
        expect((await open({ linkId })).data?.answer).toEqual(saved);
        const other = await open({ linkId: await linkOf('Birch') });
        expect(other.data?.answer).toBeUndefined();
        const { data } = await ask({ semesterId });
        expect(data?.teachers.map(({ answer }) => answer)).toEqual([
            saved,
            undefined,
        ]);
    });

    it('drops a reply about a unit staff no longer ask about', async () => {
        await ask({ semesterId, units: [FOOD] });
        const linkId = await linkOf('Ash');
        const { data } = await open({ linkId, answer: ANSWER });
        expect(data?.answer?.replies).toEqual({});
    });

    it('opens nothing for a wrong link, or a teacher who has left', async () => {
        await ask({ semesterId, units: [FIRE] });
        const linkId = await linkOf('Ash');
        await setFirestoreDoc('teachers', 'a', {
            first_name: 'Ash',
            archived: true,
        });
        const statuses = await Promise.all(
            [linkId, 'wrong', 'a/b', '', undefined].map((linkId) =>
                open({ linkId }).then(({ status }) => status)
            )
        );
        expect(statuses).toEqual([404, 404, 404, 404, 404]);
    });

    it('refuses what it does not understand', async () => {
        await ask({ semesterId, units: [FIRE] });
        const linkId = await linkOf('Ash');
        const answers = [
            null,
            { ...ANSWER, replies: { fire: 'perhaps' } },
            { ...ANSWER, days: ['Someday'] },
            { ...ANSWER, idea: 'x'.repeat(501) },
        ].map((answer) => open({ linkId, answer }));
        const asks = [
            { semesterId: 'sometime' },
            { semesterId, units: [] },
            { semesterId, units: [FIRE, FIRE] },
            { semesterId, units: [{ ...FIRE, helps: -1 }] },
        ].map((data) => ask(data));
        const statuses = (await Promise.all([...answers, ...asks])).map(
            ({ status }) => status
        );
        expect(statuses).toEqual(Array(8).fill(400));
        expect((await open({ linkId })).data?.answer).toBeUndefined();
    });
});
