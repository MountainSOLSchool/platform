import { configureStore, Tuple } from '@reduxjs/toolkit';
import { createEpicMiddleware } from 'redux-observable';
import loginReducer, { loginSlice, selectLoginViewModel } from './loginSlice';
import { sendPasswordEmailEpic, submitLoginEpic } from './loginEpics';

const mockSignIn = jest.fn();
const mockSendEmail = jest.fn();
jest.mock('@sol/ts/firebase/firebase-config', () => ({
    getSolAuthClient: () => ({
        signInWithEmailAndPassword: (...args: Array<string>) =>
            mockSignIn(...args),
        sendPasswordResetEmail: (...args: Array<string>) =>
            mockSendEmail(...args),
    }),
}));

const EMAIL = 'robin@example.com';

describe('student portal sign-in', () => {
    const push = jest.fn();

    const setUp = (email = EMAIL, password = 'secret') => {
        const epics = createEpicMiddleware();
        const store = configureStore({
            reducer: { login: loginReducer },
            middleware: () => new Tuple(epics),
        });
        epics.run(submitLoginEpic({ push } as never) as never);
        epics.run(sendPasswordEmailEpic as never);
        store.dispatch(loginSlice.actions.setEmail(email));
        store.dispatch(loginSlice.actions.setPassword(password));
        const view = () => selectLoginViewModel(store.getState());
        const run = async (action: { type: string }) => {
            store.dispatch(action);
            await new Promise((done) => setTimeout(done));
            return view();
        };
        return { run };
    };

    beforeEach(() => {
        jest.resetAllMocks();
        mockSignIn.mockResolvedValue({});
        mockSendEmail.mockResolvedValue(undefined);
    });

    it('opens the portal, ignoring spaces around the email', async () => {
        const view = await setUp(` ${EMAIL} `).run(loginSlice.actions.logIn());
        expect(mockSignIn).toHaveBeenCalledWith(EMAIL, 'secret');
        expect(push).toHaveBeenCalledWith('/');
        expect(view.problem).toBe('');
    });

    it('explains that an old password may have stopped working', async () => {
        mockSignIn.mockRejectedValue({ code: 'auth/invalid-credential' });
        const view = await setUp().run(loginSlice.actions.logIn());
        expect(view.problem).toContain('may have stopped working');
        expect(view.isSubmitInProgress).toBe(false);
        expect(push).not.toHaveBeenCalled();
    });

    it.each([
        ['auth/too-many-requests', 'Too many tries'],
        ['auth/network-request-failed', 'Check your connection'],
    ])('says what to do after %s', async (code, message) => {
        mockSignIn.mockRejectedValue({ code });
        const view = await setUp().run(loginSlice.actions.logIn());
        expect(view.problem).toContain(message);
    });

    it.each([
        ['', '', ['email', 'password']],
        [EMAIL, '', ['password']],
        ['', 'secret', ['email']],
    ])(
        'asks for what is missing with %j and %j, and stops waiting',
        async (email, password, missing) => {
            const view = await setUp(email, password).run(
                loginSlice.actions.logIn()
            );
            expect(mockSignIn).not.toHaveBeenCalled();
            expect(view.isSubmitInProgress).toBe(false);
            expect(view.problem).toBe('');
            expect(
                Object.entries(view.errors)
                    .filter(([, error]) => error)
                    .map(([field]) => field)
            ).toEqual(missing);
        }
    );

    it('emails a link to set a new password', async () => {
        const { passwordEmail } = await setUp(EMAIL, '').run(
            loginSlice.actions.sendPasswordEmail()
        );
        expect(mockSendEmail).toHaveBeenCalledWith(EMAIL);
        expect(passwordEmail.sent).toContain(EMAIL);
        expect(passwordEmail.isSending).toBe(false);
    });

    it('answers the same for an address with no account', async () => {
        const known = await setUp().run(loginSlice.actions.sendPasswordEmail());
        mockSendEmail.mockRejectedValue({ code: 'auth/user-not-found' });
        const unknown = await setUp().run(
            loginSlice.actions.sendPasswordEmail()
        );
        expect(unknown.passwordEmail).toEqual(known.passwordEmail);
    });

    it('names the address it went to, even if the box was edited', async () => {
        const { run } = setUp();
        const sending = run(loginSlice.actions.sendPasswordEmail());
        await run(loginSlice.actions.setEmail('other@example.com'));
        const { passwordEmail } = await sending;
        expect(passwordEmail.sent).toContain(EMAIL);
        expect(passwordEmail.sent).not.toContain('other@example.com');
    });

    it('needs an email address first', async () => {
        const { passwordEmail } = await setUp('  ').run(
            loginSlice.actions.sendPasswordEmail()
        );
        expect(mockSendEmail).not.toHaveBeenCalled();
        expect(passwordEmail.problem).toContain('Enter your email');
    });

    it("says so when the email couldn't be sent", async () => {
        mockSendEmail.mockRejectedValue({
            code: 'auth/network-request-failed',
        });
        const { passwordEmail } = await setUp().run(
            loginSlice.actions.sendPasswordEmail()
        );
        expect(passwordEmail.sent).toBe('');
        expect(passwordEmail.problem).toContain("couldn't send");
    });
});
