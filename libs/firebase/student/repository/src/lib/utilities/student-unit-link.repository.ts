import { randomBytes } from 'node:crypto';
import { DatabaseUtility } from '@sol/firebase/database';

/**
 * Private links to a student's units page, which works without signing in.
 * Whoever has the link can see the page, so the link is a random value that
 * says nothing about the student and is only ever given to their family.
 * Deleting a student's documents here turns their links off.
 */
export class StudentUnitLinkRepository {
    static async getOrCreate(studentId: string): Promise<string> {
        const existing = await this.links
            .where('studentId', '==', studentId)
            .limit(1)
            .get();
        if (!existing.empty) {
            return existing.docs[0].id;
        }
        const linkId = randomBytes(16).toString('base64url');
        await this.links.doc(linkId).create({ studentId });
        return linkId;
    }

    static async getStudentId(linkId: string): Promise<string | undefined> {
        return (await this.links.doc(linkId).get()).data()?.['studentId'];
    }

    private static get links() {
        return DatabaseUtility.getDatabase().collection('student_unit_links');
    }
}
