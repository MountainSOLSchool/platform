import { ClassPick, Picks } from './basket';

const KEY = 'sol-enroll-picks-v1';
const CODES_KEY = 'sol-enroll-codes-v1';

const isPick = (value: unknown): value is ClassPick => {
    const pick = value as Partial<ClassPick> | null;
    return (
        typeof pick?.semesterId === 'string' &&
        Array.isArray(pick.optionIds) &&
        pick.optionIds.every((id) => typeof id === 'string') &&
        (pick.amount === undefined || Number.isFinite(pick.amount))
    );
};

/** Storage can be blocked or hold something old; picks are then just empty. */
export function readPicks(): Picks {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
        return Object.fromEntries(
            Object.entries(saved ?? {}).filter(([, pick]) => isPick(pick))
        ) as Picks;
    } catch {
        return {};
    }
}

export function writePicks(picks: Picks): void {
    try {
        localStorage.setItem(KEY, JSON.stringify(picks));
    } catch {
        // Picks still work for this visit.
    }
}

/** Only for this tab: a code isn't for whoever uses the computer next. */
export function readCodes(): Array<string> {
    try {
        const saved: unknown = JSON.parse(
            sessionStorage.getItem(CODES_KEY) ?? '[]'
        );
        return Array.isArray(saved)
            ? saved.filter((code) => typeof code === 'string')
            : [];
    } catch {
        return [];
    }
}

export function writeCodes(codes: Array<string>): void {
    try {
        sessionStorage.setItem(CODES_KEY, JSON.stringify(codes));
    } catch {
        // Codes still work until the page is reloaded.
    }
}
