import type { FirebaseApp } from 'firebase/app';
import {
    type AppCheckToken,
    initializeAppCheck,
    ReCaptchaEnterpriseProvider,
} from 'firebase/app-check';
import { appCheckSiteKey } from './sol-firebase-config';

type TokenProvider = ReCaptchaEnterpriseProvider & {
    getToken(): Promise<AppCheckToken>;
};

export const RECAPTCHA_WAIT_MS = 5_000;

/**
 * Starts App Check, which adds a token to every function call to prove it came
 * from our site. Never throws: without a token calls still go out, and the
 * function decides what to do with them.
 */
export function startAppCheck(app: FirebaseApp, siteKey = appCheckSiteKey) {
    if (!siteKey) {
        return;
    }
    try {
        initializeAppCheck(app, {
            provider: boundedRecaptchaProvider(siteKey),
            isTokenAutoRefreshEnabled: true,
        });
    } catch (error) {
        console.warn('App Check could not start', error);
    }
}

/**
 * When a privacy filter blocks reCAPTCHA's script, the Firebase SDK waits for
 * it forever, and every function call waits with it. This gives up after
 * `waitMs` so the call goes out without a token, then stops waiting at all
 * until the script turns up. Learned on Maple & Spruce (its ADR-037).
 *
 * `getToken` is the provider's internal entry point, which the SDK calls.
 */
export function boundedRecaptchaProvider(
    siteKey: string,
    waitMs = RECAPTCHA_WAIT_MS
): TokenProvider {
    const provider = new ReCaptchaEnterpriseProvider(
        siteKey
    ) as unknown as TokenProvider;
    const getToken = provider.getToken.bind(provider);
    let gaveUp = false;

    provider.getToken = () => {
        if (gaveUp && !isRecaptchaLoaded()) {
            return Promise.reject(new Error('reCAPTCHA did not load'));
        }
        let timer: ReturnType<typeof setTimeout>;
        return Promise.race([
            getToken(),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => {
                    gaveUp = true;
                    reject(new Error('reCAPTCHA did not answer'));
                }, waitMs);
            }),
        ]).finally(() => clearTimeout(timer));
    };
    return provider;
}

const isRecaptchaLoaded = () =>
    !!(globalThis as { grecaptcha?: { enterprise?: unknown } }).grecaptcha
        ?.enterprise;
