import { ClassPick, Picks } from './basket';

const KEY = 'sol-enroll-picks-v1';

const isPick = (value: unknown): value is ClassPick => {
    const pick = value as Partial<ClassPick> | null;
    return (
        typeof pick?.semesterId === 'string' &&
        Array.isArray(pick.optionIds) &&
        pick.optionIds.every((id) => typeof id === 'string') &&
        (pick.amount === undefined || typeof pick.amount === 'number')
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
