export interface LoginViewModel {
    email: string;
    isSubmitInProgress: boolean;
    /** Why signing in failed, for the reader. Empty when it hasn't. */
    problem: string;
    passwordEmail: PasswordEmailViewModel;
    errors: {
        email: string;
        password: string;
    };
}

export interface PasswordEmailViewModel {
    isSending: boolean;
    sent: string;
    problem: string;
}
