import type { Request } from 'firebase-functions/v2/https';
import { AuthUtility, Role, type Caller } from './auth.utility';

/** Who may call an endpoint. Every endpoint has exactly one of these. */
export type Access =
    | { type: 'public'; reason: string }
    | { type: 'signedIn' }
    | { type: 'roles'; roles: ReadonlyArray<Role> }
    | {
          type: 'studentFamily';
          /** Where the student's ID is in the request data, e.g. `student.id`. */
          studentIdPath: string;
          /** Lets a request through when it names no student. */
          allowNewStudent: boolean;
      };

export type AccessDecision =
    { granted: true; caller?: Caller } | { granted: false };

const REFUSED: AccessDecision = { granted: false };

export async function decideAccess(
    access: Access,
    request: Pick<Request, 'headers' | 'body'>
): Promise<AccessDecision> {
    if (access.type === 'public') {
        return { granted: true };
    }

    const caller = await AuthUtility.getCaller(request);
    if (!caller) {
        return REFUSED;
    }

    switch (access.type) {
        case 'signedIn':
            return { granted: true, caller };
        case 'roles': {
            const held = await Promise.all(
                access.roles.map((role) =>
                    AuthUtility.hasRole(caller.uid, role)
                )
            );
            return held.length > 0 && held.every(Boolean)
                ? { granted: true, caller }
                : REFUSED;
        }
        case 'studentFamily': {
            const studentId = valueAt(request.body?.data, access.studentIdPath);
            return (await canManageStudent(caller, studentId, access))
                ? { granted: true, caller }
                : REFUSED;
        }
    }
}

async function canManageStudent(
    caller: Caller,
    studentId: unknown,
    { allowNewStudent }: { allowNewStudent: boolean }
): Promise<boolean> {
    if (studentId === undefined || studentId === null || studentId === '') {
        return allowNewStudent;
    }
    if (typeof studentId !== 'string' || studentId.includes('/')) {
        return false;
    }
    return (
        (await AuthUtility.getUserStudentIds(caller)).includes(studentId) ||
        (await AuthUtility.hasRole(caller.uid, Role.Admin))
    );
}

export function valueAt(data: unknown, path: string): unknown {
    return path
        .split('.')
        .reduce<unknown>(
            (value, key) =>
                typeof value === 'object' && value !== null
                    ? (value as Record<string, unknown>)[key]
                    : undefined,
            data
        );
}
