const deliverMail = jest.fn();
const alertStaff = jest.fn();
jest.mock('./alert-staff', () => ({
    alertStaff: (...args: Array<unknown>) => alertStaff(...args),
}));
const createTransport = jest.fn((..._options: Array<unknown>) => 'server');
jest.mock('./deliver-mail', () => ({
    deliverMail: (...args: Array<unknown>) => deliverMail(...args),
}));
jest.mock('nodemailer', () => ({
    createTransport: (...args: Array<unknown>) => createTransport(...args),
}));

import { sendQueuedMail } from './send-queued-mail';

const run = () =>
    sendQueuedMail.run({
        params: { mailId: 'm1' },
        data: { ref: 'ref', data: () => ({ to: 'robin@test.com' }) },
    } as never);
const maySendTo = (address: string) =>
    deliverMail.mock.calls[0][2](address) as boolean;

describe('sendQueuedMail', () => {
    const info = jest.spyOn(console, 'info').mockImplementation();
    const error = jest.spyOn(console, 'error').mockImplementation();
    const before = { ...process.env };
    beforeEach(() => {
        jest.clearAllMocks();
        deliverMail.mockResolvedValue('sent');
        delete process.env['FUNCTIONS_EMULATOR'];
        process.env['SMTP_LOGIN'] = '{"user":"key","password":"test-only"}';
        process.env['EMAIL_RECIPIENTS'] = 'anyone';
    });
    afterAll(() => {
        process.env = before;
    });

    it('watches new mail, and is tried again when it throws', () => {
        expect(sendQueuedMail.__endpoint.eventTrigger).toMatchObject({
            retry: true,
            eventFilterPathPatterns: { document: 'mail/{mailId}' },
        });
    });

    it('logs in to Amazon, and logs the id but not the recipient', async () => {
        await run();
        expect(createTransport).toHaveBeenCalledWith(
            expect.objectContaining({
                host: 'email-smtp.us-east-1.amazonaws.com',
                secure: true,
                auth: { user: 'key', pass: 'test-only' },
            }),
            { from: 'Mountain SOL School <info@mountainsol.org>' }
        );
        expect(alertStaff).not.toHaveBeenCalled();
        expect(info.mock.calls).toEqual([['[sendQueuedMail] mail/m1: sent']]);
    });

    it('sends to anyone in production', async () => {
        await run();
        expect(maySendTo('robin@test.com')).toBe(true);
    });

    it.each(['david+dev@mountainsol.org', 'nobody', ''])(
        'emails no family or staff inbox when the setting is "%s"',
        async (setting) => {
            process.env['EMAIL_RECIPIENTS'] = setting;
            await run();
            expect(maySendTo('david+dev@mountainsol.org')).toBe(
                setting === 'david+dev@mountainsol.org'
            );
            expect(maySendTo('david@mountainsol.org')).toBe(false);
            expect(maySendTo('School <info@mountainsol.org>')).toBe(false);
            expect(maySendTo('robin@test.com')).toBe(false);
        }
    );

    it('logs a failure as an error, and tells staff', async () => {
        deliverMail.mockResolvedValue('failed');
        await run();
        expect(error).toHaveBeenCalledWith('[sendQueuedMail] mail/m1: failed');
        expect(alertStaff).toHaveBeenCalledWith('ref');
    });

    it('lets a failed login through, which is what tries again', async () => {
        deliverMail.mockRejectedValue(new Error('Invalid login'));
        await expect(run()).rejects.toThrow('Invalid login');
    });

    it('sends nothing from the emulator', async () => {
        process.env['FUNCTIONS_EMULATOR'] = 'true';
        await run();
        expect(deliverMail).not.toHaveBeenCalled();
    });
});
