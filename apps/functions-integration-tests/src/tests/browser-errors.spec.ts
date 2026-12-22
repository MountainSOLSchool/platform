import {
    callFunction,
    clearFirestoreEmulator,
    listFirestoreDocs,
    setFirestoreDoc,
} from '../utils';

const report = (message: string, page = '/enroll/pay') =>
    callFunction({
        functionName: 'reportBrowserError',
        data: { message, page, places: ['main-A.js:1:2'] },
    });
const emails = async () =>
    (await listFirestoreDocs('mail')).filter(({ id }) =>
        id.startsWith('browser-error-')
    );

describe('Browser error reports', () => {
    beforeEach(clearFirestoreEmulator);
    afterAll(clearFirestoreEmulator);

    it('emails once about a problem, however many people have it', async () => {
        await report('Error: broke');
        await Promise.all([1, 2, 3].map(() => report('Error: broke')));
        await report('Error: broke', '/classes');

        const sent = await emails();
        expect(sent).toHaveLength(2);
        expect(sent.map(({ data }) => data['to'])).toEqual([
            'david@mountainsol.org',
            'david@mountainsol.org',
        ]);
    });

    it('cleans a report sent by hand', async () => {
        const { status } = await report(
            'Fern said "peanut", see https://example.com or x@example.com'
        );
        expect(status).toBe(200);
        expect(JSON.stringify(await emails())).not.toMatch(/peanut|example/);
    });

    it('refuses anything else, and sends nothing', async () => {
        expect((await report('')).status).toBe(400);
        expect((await report('Error', '/enroll?name=Fern')).status).toBe(400);
        expect(await emails()).toEqual([]);
    });

    it('stops at ten emails a day', async () => {
        const day = new Date().toISOString().slice(0, 10);
        await setFirestoreDoc('browser_error_emails', day, { sent: 9 });
        await report('Error: first');
        await report('Error: second');

        const sent = await emails();
        expect(sent).toHaveLength(1);
        expect(JSON.stringify(sent)).toContain('last one today');
    });
});
