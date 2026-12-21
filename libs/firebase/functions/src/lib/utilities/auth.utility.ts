import { UserRecord, getAuth } from 'firebase-admin/auth';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { Request } from 'firebase-functions/v2/https';
import type * as express from 'express';
import { DatabaseUtility } from '@sol/firebase/database';

export enum Role {
    Admin = 'admin',
    MedicAdmin = 'medic_admin',
    /** Only people listed in `finance_users`; being an admin doesn't grant it. */
    Finance = 'finance',
}

export class AuthUtility {
    static validateRole(
        request: Request,
        response: express.Response,
        role: Role
    ): Promise<void> {
        switch (role) {
            case Role.MedicAdmin:
                return AuthUtility.validateIsMedicAdmin(request, response);
            case Role.Finance:
                return AuthUtility.validateIsFinance(request, response);
            case Role.Admin:
            default:
                return AuthUtility.validateIsAdmin(request, response);
        }
    }
    public static async validateIsAdmin(req: Request, res: express.Response) {
        const decoded = await AuthUtility.validateFirebaseIdToken(req, res);
        if (!decoded) {
            // validateFirebaseIdToken already sent a 403; sending again throws
            // ERR_HTTP_HEADERS_SENT.
            return;
        }
        const isAdmin = await AuthUtility.isAdmin(decoded.uid);
        if (!isAdmin) {
            res.status(403).send();
        }
    }

    /**
     * Whether a public endpoint is being called by an admin. Never replies, so
     * a missing or invalid token just means "no".
     */
    public static async isAdminRequest(
        req: Pick<Request, 'headers'>
    ): Promise<boolean> {
        const [, idToken] = req.headers.authorization?.split('Bearer ') ?? [];
        if (!idToken) {
            return false;
        }
        const decoded = await getAuth()
            .verifyIdToken(idToken)
            .catch(() => undefined);
        return !!decoded && (await AuthUtility.isAdmin(decoded.uid));
    }

    private static async isAdmin(userId: string): Promise<boolean> {
        const db = DatabaseUtility.getDatabase();
        const admin = await DatabaseUtility.fetchFirstMatchingDocument(
            db.collection('admins'),
            ['userId', '==', userId]
        );
        return !!admin;
    }

    public static async validateIsMedicAdmin(
        req: Request,
        res: express.Response
    ) {
        const decoded = await AuthUtility.validateFirebaseIdToken(req, res);
        if (!decoded) {
            // validateFirebaseIdToken already sent a 403; sending again throws
            // ERR_HTTP_HEADERS_SENT.
            return;
        }
        const isMedicAdmin = await AuthUtility.isMedicAdmin(decoded.uid);
        if (!isMedicAdmin) {
            res.status(403).send();
        }
    }

    public static async validateIsFinance(req: Request, res: express.Response) {
        const decoded = await AuthUtility.validateFirebaseIdToken(req, res);
        if (!decoded) {
            return;
        }
        if (!(await AuthUtility.isFinance(decoded.uid))) {
            res.status(403).send();
        }
    }

    private static async isFinance(userId: string): Promise<boolean> {
        const financeUser = await DatabaseUtility.fetchFirstMatchingDocument(
            DatabaseUtility.getDatabase().collection('finance_users'),
            ['userId', '==', userId]
        );
        return !!financeUser;
    }

    private static async isMedicAdmin(userId: string): Promise<boolean> {
        const db = DatabaseUtility.getDatabase();
        const medicAdmin = await DatabaseUtility.fetchFirstMatchingDocument(
            db.collection('medic_admins'),
            ['userId', '==', userId]
        );
        return !!medicAdmin;
    }

    public static async getUserStudentIds(
        user: UserRecord
    ): Promise<Array<string>> {
        const db = DatabaseUtility.getDatabase();
        const studentEnrollments = await db
            .collection('enrollment')
            .where('userId', '==', user.uid)
            .where('status', '==', 'enrolled')
            .get();
        const nonUniqueStudents = studentEnrollments.docs.map(
            (enrollment) => enrollment.data().studentId
        );
        return Array.from(new Set(nonUniqueStudents));
    }

    public static async getUserRoles(user: UserRecord): Promise<Array<Role>> {
        const roles = new Array<Role>();
        if (await AuthUtility.isAdmin(user.uid)) {
            roles.push(Role.Admin);
        }
        if (await AuthUtility.isMedicAdmin(user.uid)) {
            roles.push(Role.MedicAdmin);
        }
        if (await AuthUtility.isFinance(user.uid)) {
            roles.push(Role.Finance);
        }
        return roles;
    }

    public static async getUserFromRequest(
        req: Request,
        res: express.Response
    ): Promise<UserRecord | void> {
        const decoded = await AuthUtility.validateFirebaseIdToken(req, res);
        if (!decoded) {
            // validateFirebaseIdToken already sent a 403; sending again throws
            // ERR_HTTP_HEADERS_SENT.
            return;
        }
        return await getAuth().getUser(decoded.uid);
    }

    public static async getUser(uid: string) {
        return await getAuth().getUser(uid);
    }

    public static async validateFirebaseIdToken(
        req: Request,
        res: express.Response
    ): Promise<DecodedIdToken | void> {
        if (
            (!req.headers.authorization ||
                !req.headers.authorization.startsWith('Bearer ')) &&
            !(req.cookies && req.cookies.__session)
        ) {
            console.error(
                'No Firebase ID token was passed as a Bearer token in the Authorization header.',
                'Make sure you authorize your request by providing the following HTTP header:',
                'Authorization: Bearer <Firebase ID Token>',
                'or by passing a "__session" cookie.'
            );
            res.status(403).send('Unauthorized');
            return;
        }

        let idToken;
        if (
            req.headers.authorization &&
            req.headers.authorization.startsWith('Bearer ')
        ) {
            // Read the ID Token from the Authorization header.
            idToken = req.headers.authorization.split('Bearer ')[1];
        } else if (req.cookies) {
            // Read the ID Token from cookie.
            idToken = req.cookies.__session;
        } else {
            // No cookie
            res.status(403).send('Unauthorized');
            return;
        }

        try {
            // TODO: validate user is admin, not just valid user
            const decodedIdToken = await getAuth().verifyIdToken(idToken);
            return decodedIdToken;
        } catch (error) {
            console.error('Error while verifying Firebase ID token:', error);
            res.status(403).send('Unauthorized');
            return;
        }
    }
}
