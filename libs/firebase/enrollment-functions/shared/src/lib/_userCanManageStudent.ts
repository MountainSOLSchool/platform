import { AuthUtility, Role } from '@sol/firebase/functions';
import { UserRecord } from 'firebase-admin/auth';
import { Response } from 'firebase-functions/v1';

/**
 * Whether the user is an admin or has enrolled this student. If not, a 403 has
 * been sent and the caller must return: replying does not stop the handler.
 */
export const _userCanManageStudent = async (
    user: UserRecord,
    studentId: string,
    response: Response
): Promise<boolean> => {
    const isAdmin = (await AuthUtility.getUserRoles(user)).includes(Role.Admin);
    const canManage =
        isAdmin ||
        (await AuthUtility.getUserStudentIds(user)).includes(studentId);
    if (!canManage) {
        response.status(403).send();
    }
    return canManage;
};
