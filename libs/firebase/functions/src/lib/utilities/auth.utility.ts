import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { Request } from 'firebase-functions/v2/https';
import { DatabaseUtility } from '@sol/firebase/database';

export enum Role {
    Admin = 'admin',
    MedicAdmin = 'medic_admin',
    /** Only people listed in `finance_users`; being an admin doesn't grant it. */
    Finance = 'finance',
}

/** Starts the Admin SDK if nothing has yet; importing this must not. */
const auth = () => getAuth(getApps()[0] ?? initializeApp());

/** The signed-in person making a request, from their verified ID token. */
export interface Caller {
    uid: string;
    email?: string;
}

const ROLE_COLLECTIONS: Record<Role, string> = {
    [Role.Admin]: 'admins',
    [Role.MedicAdmin]: 'medic_admins',
    [Role.Finance]: 'finance_users',
};

/**
 * Answers questions about who is calling. Nothing here replies to the request:
 * refusing is the endpoint builder's job (see `access.utility.ts`).
 */
export class AuthUtility {
    static async getCaller(
        request: Pick<Request, 'headers'>
    ): Promise<Caller | undefined> {
        const [, idToken] =
            request.headers.authorization?.match(/^Bearer (.+)$/) ?? [];
        if (!idToken) {
            return undefined;
        }
        try {
            const { uid, email } = await auth().verifyIdToken(idToken);
            return { uid, email };
        } catch (error) {
            console.error('Error while verifying Firebase ID token:', error);
            return undefined;
        }
    }

    static async hasRole(uid: string, role: Role): Promise<boolean> {
        return !!(await DatabaseUtility.fetchFirstMatchingDocument(
            DatabaseUtility.getDatabase().collection(ROLE_COLLECTIONS[role]),
            ['userId', '==', uid]
        ));
    }

    static async getUserRoles({ uid }: Caller): Promise<Array<Role>> {
        const roles = Object.values(Role);
        const held = await Promise.all(
            roles.map((role) => AuthUtility.hasRole(uid, role))
        );
        return roles.filter((_, index) => held[index]);
    }

    /**
     * The children this account may see: those it enrolled, also after a
     * cancellation, unless staff removed its access to them.
     */
    static async getUserStudentIds({ uid }: Caller): Promise<Array<string>> {
        const { docs } = await DatabaseUtility.getDatabase()
            .collection('enrollment')
            .where('userId', '==', uid)
            .where('status', 'in', ['enrolled', 'revoked'])
            .get();
        const enrollments = docs.map((doc) => doc.data());
        const removed = new Set(
            enrollments
                .filter(({ childAccess }) => childAccess === 'removed')
                .map(({ studentId }) => studentId)
        );
        return Array.from(
            new Set(
                enrollments
                    .filter(
                        ({ status, childAccess, studentId }) =>
                            (status === 'enrolled' || childAccess === 'kept') &&
                            !removed.has(studentId)
                    )
                    .map(({ studentId }) => studentId)
            )
        );
    }

    static async getUser(uid: string) {
        return await auth().getUser(uid);
    }
}
