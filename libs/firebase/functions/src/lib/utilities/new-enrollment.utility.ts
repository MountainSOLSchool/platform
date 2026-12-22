import { DatabaseUtility } from '@sol/firebase/database';
import { AuthUtility, Role, type Caller } from './auth.utility';

/**
 * The on/off switch for the new enrollment (#399): `isOpen` in
 * `config/newEnrollment`. Closed unless it says otherwise.
 */
export class NewEnrollmentUtility {
    static async isOpen(): Promise<boolean> {
        const setting = await DatabaseUtility.getDatabase()
            .collection('config')
            .doc('newEnrollment')
            .get();
        return setting.data()?.['isOpen'] === true;
    }

    /** Admins can always try it. */
    static async isOpenTo(caller: Caller | undefined): Promise<boolean> {
        return (
            (await this.isOpen()) ||
            (!!caller && (await AuthUtility.hasRole(caller.uid, Role.Admin)))
        );
    }
}
