import { describeProblem } from './sign-in-problem';

describe('describeProblem', () => {
    it('says nothing when the parent closed the Google window', () => {
        expect(
            describeProblem({ code: 'auth/popup-closed-by-user' })
        ).toBeUndefined();
    });

    it("doesn't reveal whether an email has an account", () => {
        const wrongPassword = describeProblem({ code: 'auth/wrong-password' });
        expect(wrongPassword).toMatch(/don't match/);
        expect(describeProblem({ code: 'auth/user-not-found' })).toBe(
            wrongPassword
        );
        expect(describeProblem({ code: 'auth/invalid-credential' })).toBe(
            wrongPassword
        );
    });

    it.each([{ code: 'auth/something-new' }, new Error('x'), null, undefined])(
        'always offers a way forward for %p',
        (error) => {
            expect(describeProblem(error)).toMatch(/info@mountainsol\.org/);
        }
    );
});
