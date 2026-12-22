import { TestBed } from '@angular/core/testing';
import { FIRE_AUTH } from '@sol/angular/firebase/adapter';
import { UsageCountService } from '@sol/angular/usage-counts';
import { getAdditionalUserInfo } from 'firebase/auth';
import { SignInService } from './sign-in.service';

jest.mock('@sol/angular/firebase/adapter', () => ({ FIRE_AUTH: 'FIRE_AUTH' }));
jest.mock('firebase/auth', () => ({ getAdditionalUserInfo: jest.fn() }));

/** Deleting an account can't be undone, so pin exactly when it happens. */
describe('SignInService.discardNewAccount', () => {
    const remove = jest.fn();
    const signOut = jest.fn();
    const credential = { user: { email: 'a@b.test', delete: remove } };

    const setup = (isNewUser: boolean) => {
        jest.mocked(getAdditionalUserInfo).mockReturnValue({
            isNewUser,
        } as never);
        TestBed.configureTestingModule({
            providers: [
                {
                    provide: FIRE_AUTH,
                    useValue: {
                        signInWithGoogle: async () => credential,
                        signOut,
                    },
                },
                {
                    provide: UsageCountService,
                    useValue: { countEvent: jest.fn() },
                },
            ],
        });
        return TestBed.inject(SignInService);
    };

    beforeEach(() => jest.clearAllMocks());

    it('removes the account this sign-in just created', async () => {
        const service = setup(true);
        await service.withGoogle();
        await service.discardNewAccount();
        expect(remove).toHaveBeenCalledTimes(1);
    });

    it('never removes an existing account', async () => {
        const service = setup(false);
        await service.withGoogle();
        await service.discardNewAccount();
        expect(remove).not.toHaveBeenCalled();
        expect(signOut).toHaveBeenCalledTimes(1);
    });

    it('only signs out when nothing was created on this page', async () => {
        await setup(true).discardNewAccount();
        expect(remove).not.toHaveBeenCalled();
        expect(signOut).toHaveBeenCalledTimes(1);
    });
});
