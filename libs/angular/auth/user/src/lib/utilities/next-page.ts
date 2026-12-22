import type { ParamMap } from '@angular/router';

const NEXT = 'next';

/** The page someone was on their way to, for the sign-in page's address. */
export const comingBackTo = (path: string): Record<string, string> => ({
    [NEXT]: path,
});

/** Only ever a page of ours: anyone can make a link with something else. */
export function nextPage(params: ParamMap): string {
    const path = params.get(NEXT) ?? '';
    return /^\/(?![/\\])/.test(path) && !path.startsWith('/user/') ? path : '/';
}
