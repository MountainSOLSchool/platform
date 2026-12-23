import type { ParamMap } from '@angular/router';

/** Says a parent was on their way to add a class, and for which child. */
export const ADD = 'add';

/** Where to go once signed in. The address can hold anything, so check it. */
export function afterSignIn(params: ParamMap): Array<string> {
    const child = params.get(ADD);
    if (child === null) return ['/enroll/who'];
    return /^[\w-]{1,100}$/.test(child)
        ? ['/enroll/add', child]
        : ['/enroll/add'];
}

/** Keeps that in mind on the way to another sign-in page. */
export const keepAdding = (params: ParamMap): Record<string, string> => {
    const child = params.get(ADD);
    return child === null ? {} : { [ADD]: child };
};
