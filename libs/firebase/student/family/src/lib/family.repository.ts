import { DatabaseUtility } from '@sol/firebase/database';
import type { Family } from '@sol/student/domain';
import { checkFamily, FamilyProblem } from './check-family';
import { describeFamily, FamilyView, planStudentUpdates } from './family';
import { StoredStudent } from './family-sections';

export type SaveFamilyResult =
    { saved: FamilyView } | { problems: Array<FamilyProblem> };

type Read = (
    ...refs: Array<FirebaseFirestore.DocumentReference>
) => Promise<Array<FirebaseFirestore.DocumentSnapshot>>;

/**
 * A family belongs to one account: `families/{uid}`. Callers pass the students
 * that account may manage.
 */
export class FamilyRepository {
    static async get(
        userId: string,
        studentIds: Array<string>
    ): Promise<FamilyView> {
        const { stored, students } = await this.load(
            (...refs) => this.database.getAll(...refs),
            userId,
            studentIds
        );
        return describeFamily(stored, students);
    }

    /** Saves the family and its children together, or nothing at all. */
    static async save(
        userId: string,
        studentIds: Array<string>,
        request: { changes: unknown; alsoUpdate: Array<string> }
    ): Promise<SaveFamilyResult> {
        const { changes, problems } = checkFamily(request.changes);
        if (problems.length > 0) return { problems };

        const saved = await this.database.runTransaction(
            async (transaction) => {
                const { stored, students } = await this.load(
                    (...refs) => transaction.getAll(...refs),
                    userId,
                    studentIds
                );
                const before = describeFamily(stored, students).family;
                const updates = planStudentUpdates(
                    before,
                    changes,
                    students,
                    request.alsoUpdate
                );
                const family = { ...before, ...changes };

                transaction.set(this.familyRef(userId), {
                    ...family,
                    updatedAt: new Date().toISOString(),
                });
                for (const { id, fields } of updates) {
                    transaction.update(this.studentRef(id), fields);
                }
                return describeFamily(
                    family,
                    students.map((student) => ({
                        ...student,
                        ...updates.find(({ id }) => id === student.id)?.fields,
                    }))
                );
            }
        );
        return { saved };
    }

    private static async load(
        read: Read,
        userId: string,
        studentIds: Array<string>
    ): Promise<{ stored: Partial<Family>; students: Array<StoredStudent> }> {
        const [family, ...students] = await read(
            this.familyRef(userId),
            ...studentIds.map((id) => this.studentRef(id))
        );
        return {
            stored: (family.data() ?? {}) as Partial<Family>,
            students: students
                .filter((student) => student.exists)
                .map((student) => ({ ...student.data(), id: student.id })),
        };
    }

    private static familyRef(userId: string) {
        return this.database.collection('families').doc(userId);
    }

    private static studentRef(id: string) {
        return this.database.collection('students').doc(id);
    }

    private static get database() {
        return DatabaseUtility.getDatabase();
    }
}
