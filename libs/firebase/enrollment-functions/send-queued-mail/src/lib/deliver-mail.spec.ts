import { createServer, type AddressInfo } from 'node:net';
import type { DocumentReference } from 'firebase-admin/firestore';
import { createTransport } from 'nodemailer';
import { deliverMail } from './deliver-mail';

type Doc = Record<string, unknown>;

const SCHOOL = 'Mountain SOL School <info@mountainsol.org>';

/** Just enough Firestore: one document, and transactions one at a time. */
function fakeRef(stored: { data?: Doc }): DocumentReference {
    const snapshot = () => ({ data: () => structuredClone(stored.data) });
    const update = (changes: Doc) => {
        for (const [path, value] of Object.entries(changes)) {
            const keys = path.split('.');
            const last = keys.pop() as string;
            let target = stored.data as Doc;
            for (const key of keys) target = (target[key] ??= {}) as Doc;
            target[last] = value;
        }
    };
    let queue: Promise<unknown> = Promise.resolve();
    return {
        get: async () => snapshot(),
        update: async (changes: Doc) => update(changes),
        firestore: {
            runTransaction: (run: (transaction: unknown) => unknown) => {
                const result = queue.then(() =>
                    run({
                        get: async () => snapshot(),
                        update: (_ref: unknown, changes: Doc) =>
                            update(changes),
                    })
                );
                queue = result.catch(() => undefined);
                return result;
            },
        },
    } as unknown as DocumentReference;
}

let stored: { data?: Doc };
let ref: DocumentReference;
const transport = { verify: jest.fn(), sendMail: jest.fn() };
const maySendTo = jest.fn();

const queue = (mail: Doc) => {
    stored = { data: mail };
    ref = fakeRef(stored);
};
const deliver = () => deliverMail(ref, transport, maySendTo);
const delivery = () => stored.data?.['delivery'] as Doc;

beforeEach(() => {
    queue({ to: 'robin@test.com', message: { subject: 'Hi', text: 'Body' } });
    maySendTo.mockReset().mockReturnValue(true);
    transport.verify.mockReset().mockResolvedValue(true);
    transport.sendMail.mockReset().mockResolvedValue({
        messageId: '<1@test.com>',
        accepted: ['robin@test.com'],
        rejected: [],
        response: '250 Ok',
    });
});

describe('deliverMail', () => {
    it('sends an email and records that it went', async () => {
        await expect(deliver()).resolves.toBe('sent');
        expect(transport.sendMail).toHaveBeenCalledWith(
            expect.objectContaining({
                to: ['robin@test.com'],
                subject: 'Hi',
                text: 'Body',
                disableFileAccess: true,
            })
        );
        expect(delivery()).toMatchObject({
            state: 'SUCCESS',
            error: null,
            leaseExpireTime: null,
            info: { messageId: '<1@test.com>', response: '250 Ok' },
        });
    });

    it('uses the sender details in the message, which the extension ignores', async () => {
        const details = {
            from: SCHOOL,
            replyTo: 'staff@test.com',
            headers: { 'Auto-Submitted': 'auto-generated' },
        };
        const attachments = [
            { filename: 'Map.pdf', path: 'https://test.com/map.pdf' },
        ];
        queue({ to: 'robin@test.com', message: { ...details, attachments } });
        await deliver();
        expect(transport.sendMail).toHaveBeenCalledWith(
            expect.objectContaining({ ...details, attachments })
        );
    });

    it('prefers details at the top, where the extension reads them', async () => {
        queue({
            to: SCHOOL,
            replyTo: 'robin@test.com',
            message: { from: SCHOOL, replyTo: SCHOOL, text: 'Body' },
        });
        await deliver();
        expect(transport.sendMail).toHaveBeenCalledWith(
            expect.objectContaining({ replyTo: 'robin@test.com' })
        );
    });

    it('holds an email unless every address is allowed', async () => {
        maySendTo.mockImplementation((address) => address === SCHOOL);
        queue({ to: `robin@test.com, ${SCHOOL}`, message: { text: 'Body' } });
        await expect(deliver()).resolves.toBe('held');
        expect(transport.verify).not.toHaveBeenCalled();
        expect(stored.data).not.toHaveProperty('delivery');
    });

    it('records an error when there is no recipient', async () => {
        queue({ message: { text: 'Body' } });
        await expect(deliver()).resolves.toBe('failed');
        expect(transport.sendMail).not.toHaveBeenCalled();
        expect(delivery()).toMatchObject({
            state: 'ERROR',
            error: 'Error: The mail has no recipient',
        });
    });

    it('does not send again after a failure that may have gone through', async () => {
        transport.sendMail.mockRejectedValue(new Error('socket closed'));
        await expect(deliver()).resolves.toBe('failed');
        await expect(deliver()).resolves.toBe('failed');
        expect(transport.sendMail).toHaveBeenCalledTimes(1);
    });

    it('claims nothing when the login fails, so a later try sends it', async () => {
        transport.verify.mockRejectedValueOnce(new Error('Invalid login'));
        await expect(deliver()).rejects.toThrow('Invalid login');
        expect(stored.data).not.toHaveProperty('delivery');
        await expect(deliver()).resolves.toBe('sent');
    });

    it.each(['PROCESSING', 'SUCCESS', 'ERROR'])(
        'leaves an email that is %s alone',
        async (state) => {
            queue({ to: 'robin@test.com', delivery: { state } });
            await expect(deliver()).resolves.toBe('skipped');
            expect(transport.sendMail).not.toHaveBeenCalled();
        }
    );

    describe('when an earlier run of ours stopped partway', () => {
        const claimedUntil = (time: number) =>
            queue({
                to: 'robin@test.com',
                delivery: {
                    state: 'PROCESSING',
                    sender: 'sendQueuedMail',
                    leaseExpireTime: { toMillis: () => time },
                },
            });

        beforeEach(() =>
            jest
                .spyOn(global, 'structuredClone')
                .mockImplementation((value) => value)
        );
        afterEach(() => jest.restoreAllMocks());

        it('looks again later while that run may still be sending', async () => {
            claimedUntil(Date.now() + 1000);
            await expect(deliver()).rejects.toThrow('may still be sending');
            expect(delivery()['state']).toBe('PROCESSING');
        });

        it('then records an error, and never sends again', async () => {
            claimedUntil(Date.now() - 1000);
            await expect(deliver()).resolves.toBe('failed');
            await expect(deliver()).resolves.toBe('failed');
            expect(delivery()['state']).toBe('ERROR');
            expect(transport.sendMail).not.toHaveBeenCalled();
        });
    });

    it('does nothing when the document is gone', async () => {
        stored.data = undefined;
        await expect(deliver()).resolves.toBe('skipped');
    });

    it('sends once when it runs twice at the same moment', async () => {
        const results = await Promise.all([deliver(), deliver()]);
        expect(results.sort()).toEqual(['sent', 'skipped']);
        expect(transport.sendMail).toHaveBeenCalledTimes(1);
    });

    // The extension's steps, from its 0.2.8 source: one transaction per event,
    // new to PENDING, then PENDING to PROCESSING, and only that winner sends.
    it.each([0, 1, 2, 3, 4, 5, 6, 7, 8])(
        'sends once beside the extension, %i steps apart',
        async (steps) => {
            const extensionSends = jest.fn();
            const extensionEvent = () =>
                ref.firestore.runTransaction(async (transaction) => {
                    const data = (await transaction.get(ref)).data();
                    const state = data?.['delivery']?.state;
                    if (!state) {
                        transaction.update(ref, {
                            delivery: { state: 'PENDING' },
                        });
                    }
                    if (state === 'PENDING') {
                        transaction.update(ref, {
                            'delivery.state': 'PROCESSING',
                        });
                    }
                    return state;
                });
            const extension = async () => {
                for (let i = 0; i < steps; i++) await Promise.resolve();
                if (await extensionEvent()) return;
                if ((await extensionEvent()) === 'PENDING') extensionSends();
            };
            await Promise.all([deliver(), extension()]);
            expect(
                transport.sendMail.mock.calls.length +
                    extensionSends.mock.calls.length
            ).toBe(1);
        }
    );

    it('talks to a mail server: logs in, then sends', async () => {
        const lines: Array<string> = [];
        const server = createServer((socket) => {
            let isBody = false;
            const answer = (line: string): string | undefined => {
                if (isBody) {
                    isBody = line !== '.';
                    return isBody ? undefined : '250 Ok';
                }
                if (line === 'DATA') {
                    isBody = true;
                    return '354 go';
                }
                if (line.startsWith('EHLO'))
                    return '250-test\r\n250 AUTH PLAIN';
                return line.startsWith('AUTH') ? '235 Ok' : '250 Ok';
            };
            socket.write('220 test\r\n');
            socket.on('data', (chunk) => {
                for (const line of chunk.toString().split('\r\n')) {
                    if (!line) continue;
                    lines.push(line);
                    const reply = answer(line);
                    if (reply) socket.write(`${reply}\r\n`);
                }
            });
        });
        await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
        queue({
            to: 'robin@test.com',
            message: {
                from: SCHOOL,
                replyTo: SCHOOL,
                subject: 'Hi',
                text: 'x',
            },
        });
        const smtp = createTransport({
            host: '127.0.0.1',
            port: (server.address() as AddressInfo).port,
            ignoreTLS: true,
            auth: { user: 'school', pass: 'test-only' },
        });
        await expect(deliverMail(ref, smtp, () => true)).resolves.toBe('sent');
        server.close();

        expect(lines).toEqual(
            expect.arrayContaining([
                'RCPT TO:<robin@test.com>',
                'Subject: Hi',
                `From: ${SCHOOL}`,
                `Reply-To: ${SCHOOL}`,
            ])
        );
        expect(delivery()).toMatchObject({
            state: 'SUCCESS',
            info: { accepted: ['robin@test.com'] },
        });
    });
});
