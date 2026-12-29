import type {
    AskTeachersRequest,
    AskTeachersResponse,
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
const ANSWER = {
    replies: { fire: 'yes' as const },
    days: ['Thu' as const, 'Mon' as const],
    idea: ' Map-making ',
};
const SAVED = { ...ANSWER, days: ['Mon', 'Thu'], idea: 'Map-making' };
const EMPTY = { replies: {}, days: [], idea: ' ' };

// endpoint-access.spec.ts checks that only admins get in.
describe('askTeachers', () => {
    let idToken: string;
    const ask = (changes: object = {}) =>
        callFunction<AskTeachersRequest, AskTeachersResponse>({
            functionName: 'askTeachers',
            data: { semesterId, ...changes },
            idToken,
        });
    const answers = async () =>
        Object.fromEntries(
            (await ask()).data?.teachers.map(({ firstName, answer }) => [
                firstName,
                answer,
            ]) ?? []
        );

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

    it('starts with nothing chosen, and lists only current teachers', async () => {
        expect((await ask()).data).toEqual({
            units: [],
            teachers: [
                { id: 'a', firstName: 'Ash', lastName: 'Teacher' },
                { id: 'b', firstName: 'Birch', lastName: 'Teacher' },
            ],
        });
    });

    it('keeps both answers when two admins write them down at once', async () => {
        await ask({ units: ['fire', 'food'] });
        await Promise.all([
            ask({ said: { teacherId: 'a', answer: ANSWER } }),
            ask({ said: { teacherId: 'b', answer: ANSWER } }),
        ]);
        expect(await answers()).toEqual({ Ash: SAVED, Birch: SAVED });
        expect((await ask()).data?.units).toEqual(['fire', 'food']);
    });

    it('keeps the answers when the list changes, and each semester apart', async () => {
        await ask({ said: { teacherId: 'a', answer: ANSWER } });
        await ask({ units: ['food'] });
        expect((await answers())['Ash']).toEqual(SAVED);
        const { data } = await ask({ semesterId: 'fall2027' });
        expect(data?.units).toEqual([]);
        expect(data?.teachers[0].answer).toBeUndefined();
    });

    it('removes an answer that was cleared', async () => {
        await ask({ said: { teacherId: 'a', answer: ANSWER } });
        await ask({ said: { teacherId: 'a', answer: EMPTY } });
        expect((await answers())['Ash']).toBeUndefined();
    });

    it('refuses what it does not understand', async () => {
        const said = (answer: unknown, teacherId = 'a') =>
            ask({ said: { teacherId, answer } });
        const statuses = (
            await Promise.all([
                ask({ semesterId: 'sometime' }),
                ask({ units: [] }),
                ask({ units: ['fire', 'fire'] }),
                ask({ units: ['a/b'] }),
                ask({ said: null }),
                said(null),
                said(ANSWER, 'nobody'),
                said(ANSWER, 'c'),
                said({ ...ANSWER, replies: { fire: 'perhaps' } }),
                said({ ...ANSWER, days: ['Someday'] }),
                said({ ...ANSWER, idea: 'x'.repeat(501) }),
            ])
        ).map(({ status }) => status);
        expect(statuses).toEqual(Array(11).fill(400));
        expect(await answers()).toEqual({ Ash: undefined, Birch: undefined });
    });
});
