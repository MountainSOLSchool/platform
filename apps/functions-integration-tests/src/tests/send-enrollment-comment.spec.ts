import type { SendEnrollmentCommentResponse } from '@sol/ts/firebase/api-types';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    listFirestoreDocs,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';

describe('sendEnrollmentComment', () => {
    let parent: TestUser;
    const send = (data: object, user: TestUser | undefined = parent) =>
        callFunction<object, SendEnrollmentCommentResponse>({
            functionName: 'sendEnrollmentComment',
            idToken: user.idToken,
            data,
        });
    const emails = async () =>
        (await listFirestoreDocs('mail')).filter(({ id }) =>
            id.startsWith('enrollment-comment-')
        );

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        parent = await createTestUser('robin@test.com', 'password123');
        await setFirestoreDoc('enrollment', 'theirs', {
            userId: parent.uid,
            studentName: 'Fern Alder',
            status: 'enrolled',
        });
    });

    it('emails staff the score, the words and who to reply to', async () => {
        const { data } = await send({
            score: 2,
            comment: '  <b>Slow</b> link\nand\u0007 a long form ',
        });
        expect(data).toEqual({ isSent: true });
        const [{ data: mail }, ...others] = await emails();
        expect(others).toEqual([]);
        expect(mail['to']).toContain('info@mountainsol.org');
        const message = mail['message'] as Record<string, string>;
        expect(message['replyTo']).toBe('robin@test.com');
        expect(message['text']).toContain('2 out of 7');
        expect(message['text']).toContain('<b>Slow</b> link\nand  a long form');
        expect(message['text']).toContain('robin@test.com');
        // As plain text only, and nothing about the children.
        expect(message['html']).toBeUndefined();
        expect(JSON.stringify(mail)).not.toContain('Fern');
        expect(message['subject']).not.toContain('Slow');
    });

    it('stops after three in a day, without an error', async () => {
        for (const comment of ['One', 'Two', 'Three'])
            expect((await send({ score: 1, comment })).data?.isSent).toBe(true);
        const { status, data } = await send({ score: 1, comment: 'Four' });
        expect(status).toBe(200);
        expect(data).toEqual({ isSent: false });
        expect(await emails()).toHaveLength(3);
    });

    it.each([
        ['nothing written', { score: 2, comment: '  \n ' }],
        ['too much written', { score: 2, comment: 'a'.repeat(1001) }],
        ['no score', { comment: 'Hello' }],
        ['a score off the scale', { score: 8, comment: 'Hello' }],
        ['something other than text', { score: 2, comment: { a: 1 } }],
    ])('refuses %s', async (_, data) => {
        expect((await send(data)).status).toBe(400);
        expect(await emails()).toEqual([]);
    });

    it('refuses an account that never enrolled anyone', async () => {
        const stranger = await createTestUser('s@test.com', 'password123');
        const { status } = await send({ score: 2, comment: 'Hi' }, stranger);
        expect(status).toBe(403);
        expect(await emails()).toEqual([]);
    });
});
