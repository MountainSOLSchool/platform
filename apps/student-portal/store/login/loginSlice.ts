import { createSelector, createSlice } from '@reduxjs/toolkit';
import { LoginViewModel } from '../../app/login/login-view-model';
import { create, enforce, skipWhen, test } from 'vest';
import { Requested, RequestState } from '@sol/react/request';

const getSuite = () =>
    create(
        (login: {
            email: string;
            password: string;
            hasTriedToLogInOnce: boolean;
        }) => {
            skipWhen(
                () => !login.hasTriedToLogInOnce,
                () => {
                    test('email', 'Please enter an email', () => {
                        enforce(login.email).isNotEmpty();
                    });
                    test('password', 'Please enter a password', () => {
                        enforce(login.password).isNotEmpty();
                    });
                }
            );
        }
    );

export type State = {
    email: string;
    password: string;
    requestState: Requested<void>;
    /** Firebase's error code for the last failed sign-in. */
    signInErrorCode?: string;
    passwordEmail: 'none' | 'sending' | 'sent' | 'noEmail' | 'failed';
    /** The address the last one went to, which may since have been edited. */
    passwordEmailSentTo: string;
};

const initialState: State = {
    email: '',
    password: '',
    requestState: RequestState.Empty,
    passwordEmail: 'none',
    passwordEmailSentTo: '',
};

export const loginSlice = createSlice({
    name: 'login',
    initialState,
    reducers: {
        setEmail: (state, action: { payload: string }) => {
            state.email = action.payload;
            state.passwordEmail = 'none';
        },
        setPassword: (state, action: { payload: string }) => {
            state.password = action.payload;
        },
        setRequestState: (state, action) => {
            state.requestState = action.payload;
        },
        succeeded: (state) => {
            state.requestState = undefined;
        },
        failed: (state, action: { payload: string | undefined }) => {
            state.requestState = RequestState.Error;
            state.signInErrorCode = action.payload;
        },
        logIn: (state) => {
            state.requestState = RequestState.Loading;
            state.signInErrorCode = undefined;
        },
        sendPasswordEmail: (state) => {
            state.passwordEmail = state.email.trim() ? 'sending' : 'noEmail';
        },
        passwordEmailSent: (state, action: { payload: string }) => {
            state.passwordEmail = 'sent';
            state.passwordEmailSentTo = action.payload;
        },
        passwordEmailFailed: (state) => {
            state.passwordEmail = 'failed';
        },
    },
});

export default loginSlice.reducer;

const selectState = (state: { login: State }) => state.login;

const selectRequestState = createSelector(
    [selectState],
    (state) => state.requestState
);

export const selectIsSubmitInProgress = createSelector(
    [selectRequestState],
    (requestState) => requestState === RequestState.Loading
);

const selectEmail = createSelector([selectState], (state) => state.email);

const selectPassword = createSelector([selectState], (state) => state.password);

const selectHasTriedToLogInOnce = createSelector(
    [selectRequestState],
    (requestState) => requestState !== RequestState.Empty
);

export const selectValidationErrors = createSelector(
    [selectEmail, selectPassword, selectHasTriedToLogInOnce],
    (email, password, hasTriedToLogInOnce) => {
        const suite = getSuite();
        const result = suite.run({
            email,
            password,
            hasTriedToLogInOnce,
        });
        const errors = result.getErrors();
        return {
            email: errors?.email?.[0] ?? '',
            password: errors?.password?.[0] ?? '',
        };
    }
);

export const selectLoginForm = createSelector(
    [selectEmail, selectPassword],
    (email, password) => ({ email: email.trim(), password })
);

const WRONG_DETAILS = [
    'auth/invalid-credential',
    'auth/invalid-email',
    'auth/user-not-found',
    'auth/wrong-password',
];

export const selectSignInProblem = createSelector(
    [selectState, selectValidationErrors],
    ({ requestState, signInErrorCode }, errors) => {
        if (
            requestState !== RequestState.Error ||
            errors.email ||
            errors.password
        ) {
            return '';
        }
        if (WRONG_DETAILS.includes(signInErrorCode ?? '')) {
            return "That email and password don't match. If you've signed in to enrollment with Google or an emailed link, your old password may have stopped working. You can set a new one below.";
        }
        return signInErrorCode === 'auth/too-many-requests'
            ? 'Too many tries. Wait a few minutes, or set a new password below.'
            : "We couldn't sign you in. Check your connection and try again.";
    }
);

export const selectPasswordEmail = createSelector([selectState], (state) => ({
    isSending: state.passwordEmail === 'sending',
    sent:
        state.passwordEmail === 'sent'
            ? `If ${state.passwordEmailSentTo} has an account, we've sent it a link to set a new password. Then come back here to sign in.`
            : '',
    problem:
        state.passwordEmail === 'noEmail'
            ? 'Enter your email above first.'
            : state.passwordEmail === 'failed'
              ? "We couldn't send that email. Check the address and try again."
              : '',
}));

export const selectLoginViewModel = createSelector(
    [
        selectEmail,
        selectIsSubmitInProgress,
        selectSignInProblem,
        selectPasswordEmail,
        selectValidationErrors,
    ],
    (
        email,
        isSubmitInProgress,
        problem,
        passwordEmail,
        errors
    ): LoginViewModel => ({
        email,
        isSubmitInProgress,
        problem,
        passwordEmail,
        errors,
    })
);
