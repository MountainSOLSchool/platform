import type { DocumentReference } from 'firebase-admin/firestore';
import { alertStaff } from './alert-staff';

const create = jest.fn();
const doc = jest.fn((_id: string) => ({ create }));
const failed = (id: string) =>
    ({
        id,
        parent: { doc },
        get: async () => ({
            data: () => ({
                to: 'robin@test.com',
                message: { subject: 'Donation receipt', text: 'Private' },
            }),
        }),
    }) as unknown as DocumentReference;

describe('alertStaff', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        create.mockResolvedValue(undefined);
    });

    it('tells staff which email failed, and nothing it said', async () => {
        await alertStaff(failed('m1'));
        expect(doc).toHaveBeenCalledWith('email-failed-m1');
        const { to, message } = create.mock.calls[0][0];
        expect(to).toContain('info@mountainsol.org');
        expect(message.text).toContain('robin@test.com');
        expect(message.text).toContain('Donation receipt');
        expect(message.text).not.toContain('Private');
    });

    it('tells them once', async () => {
        create.mockRejectedValue(Object.assign(new Error(), { code: 6 }));
        await expect(alertStaff(failed('m1'))).resolves.toBeUndefined();
    });

    it('does not report a failed alert', async () => {
        await alertStaff(failed('email-failed-m1'));
        expect(create).not.toHaveBeenCalled();
    });
});
