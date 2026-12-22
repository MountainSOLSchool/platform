import { getApps, initializeApp } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import type { Request } from 'firebase-functions/v2/https';

/**
 * App Check proves a call came from our own site in a real browser. How strict
 * it is comes from `APP_CHECK_MODE` in `.env.dev` and `.env.prod`:
 *
 * - `off`: not checked. Also what a missing or misspelled value means.
 * - `monitor`: checked and logged, never refused.
 * - `enforce`: a call without a valid token is refused.
 */
export type AppCheckMode = 'off' | 'monitor' | 'enforce';

type AppCheckResult = 'valid' | 'missing' | 'invalid';

export function appCheckMode(
    value = process.env['APP_CHECK_MODE']
): AppCheckMode {
    const mode = value?.trim().toLowerCase();
    return mode === 'monitor' || mode === 'enforce' ? mode : 'off';
}

/** Whether the call may go on. Logs one line per call unless it's off. */
export async function passesAppCheck(
    request: Pick<Request, 'headers'>,
    endpoint: string,
    mode = appCheckMode()
): Promise<boolean> {
    if (mode === 'off') {
        return true;
    }
    const result = await verify(request.headers['x-firebase-appcheck']);
    console.log(JSON.stringify({ event: 'app_check', endpoint, mode, result }));
    return mode === 'monitor' || result === 'valid';
}

async function verify(
    token: string | string[] | undefined
): Promise<AppCheckResult> {
    if (typeof token !== 'string' || !token) {
        return 'missing';
    }
    try {
        await getAppCheck(getApps()[0] ?? initializeApp()).verifyToken(token);
        return 'valid';
    } catch {
        return 'invalid';
    }
}
