import { Epic, ofType } from 'redux-observable';
import { defer, filter, of, switchMap, withLatestFrom } from 'rxjs';
import { map, catchError, tap } from 'rxjs/operators';
import { getSolAuthClient } from '@sol/ts/firebase/firebase-config';
import {
    loginSlice,
    selectLoginForm,
    selectValidationErrors,
    State,
} from './loginSlice';
import { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

type LoginEpic = Epic<unknown, unknown, { login: State }>;

const codeOf = (error: unknown): string | undefined =>
    (error as { code?: string } | undefined)?.code;

export const submitLoginEpic: (router: AppRouterInstance) => LoginEpic =
    (router) => (action$, state$) =>
        action$.pipe(
            ofType(loginSlice.actions.logIn.type),
            withLatestFrom(
                state$.pipe(map(selectLoginForm)),
                state$.pipe(map(selectValidationErrors))
            ),
            switchMap(([, { email, password }, errors]) =>
                errors.email || errors.password
                    ? of(loginSlice.actions.failed(undefined))
                    : defer(() =>
                          getSolAuthClient().signInWithEmailAndPassword(
                              email,
                              password
                          )
                      ).pipe(
                          map(() => loginSlice.actions.succeeded()),
                          tap(() => router.push('/')),
                          catchError((error: unknown) =>
                              of(loginSlice.actions.failed(codeOf(error)))
                          )
                      )
            )
        );

export const sendPasswordEmailEpic: LoginEpic = (action$, state$) =>
    action$.pipe(
        ofType(loginSlice.actions.sendPasswordEmail.type),
        withLatestFrom(state$.pipe(map(selectLoginForm))),
        filter(([, { email }]) => !!email),
        switchMap(([, { email }]) =>
            defer(() => getSolAuthClient().sendPasswordResetEmail(email)).pipe(
                map(() => loginSlice.actions.passwordEmailSent(email)),
                catchError((error: unknown) =>
                    // Don't say which addresses have an account.
                    of(
                        codeOf(error) === 'auth/user-not-found'
                            ? loginSlice.actions.passwordEmailSent(email)
                            : loginSlice.actions.passwordEmailFailed()
                    )
                )
            )
        )
    );
