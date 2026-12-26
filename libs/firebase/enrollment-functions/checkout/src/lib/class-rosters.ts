import { endOfSchoolDay } from '@sol/classes/domain';
import type { ClassDbo } from '@sol/classes/repository';
import { DatabaseUtility } from '@sol/firebase/database';
import type {
    DocumentReference,
    DocumentSnapshot,
    Transaction,
} from 'firebase-admin/firestore';

export interface TakenClass {
    id: string;
    semesterId: string;
    optionIds: Array<string>;
}

interface Taker {
    childId: string;
    optionIds: Array<string>;
}

interface Roster {
    id: string;
    snapshot: DocumentSnapshot;
    options: Array<DocumentSnapshot>;
    takers: Array<Taker>;
}

/** The classes in one checkout, read and written in one transaction. */
export class ClassRosters {
    private constructor(
        private readonly transaction: Transaction,
        private readonly rosters: Array<Roster>
    ) {}

    static async read(
        transaction: Transaction,
        children: Array<{ childId: string; classes: Array<TakenClass> }>
    ): Promise<ClassRosters> {
        const database = DatabaseUtility.getDatabase();
        const takersByPath = new Map<string, Array<Taker>>();
        for (const { childId, classes } of children) {
            for (const { id, semesterId, optionIds } of classes) {
                const path = `semesters/${semesterId}/classes/${id}`;
                takersByPath.set(path, [
                    ...(takersByPath.get(path) ?? []),
                    { childId, optionIds },
                ]);
            }
        }
        const rosters = await Promise.all(
            [...takersByPath].map(async ([path, takers]) => {
                const optionIds = [
                    ...new Set(takers.flatMap((taker) => taker.optionIds)),
                ];
                const [snapshot, ...options] = await transaction.getAll(
                    database.doc(path),
                    ...optionIds.map((id) =>
                        database.doc(`${path}/additional_options/${id}`)
                    )
                );
                return { id: snapshot.id, snapshot, options, takers };
            })
        );
        return new ClassRosters(transaction, rosters);
    }

    findAlreadyEnrolled(): { childId: string; classId: string } | undefined {
        for (const { id, snapshot, takers } of this.rosters) {
            const enrolled = studentIds(dataOf(snapshot)?.students);
            const taker = takers.find(({ childId }) =>
                enrolled.includes(childId)
            );
            if (taker) return { childId: taker.childId, classId: id };
        }
        return undefined;
    }

    /** Classes without a spot for every child taking them. */
    findUnavailable(): Array<{
        id: string;
        isClosed: boolean;
        spotsLeft: number;
    }> {
        return this.rosters.flatMap(({ id, snapshot, takers }) => {
            const data = dataOf(snapshot);
            const isClosed =
                !data?.live ||
                !!data.for_information_only ||
                !!data.paused_for_enrollment ||
                endOfSchoolDay(data.registration_end_date.toMillis()) <
                    Date.now();
            const spotsLeft = !data
                ? 0
                : data.max_student_size
                  ? Math.max(
                        0,
                        data.max_student_size - (data.students?.length ?? 0)
                    )
                  : takers.length;
            return isClosed || spotsLeft < takers.length
                ? [{ id, isClosed, spotsLeft }]
                : [];
        });
    }

    addEveryone(): void {
        const database = DatabaseUtility.getDatabase();
        const refsOf = (takers: Array<Taker>) =>
            takers.map(({ childId }) => database.doc(`students/${childId}`));
        for (const { snapshot, options, takers } of this.rosters) {
            const data = dataOf(snapshot);
            const takersOf = (optionId: string) =>
                takers.filter(({ optionIds }) => optionIds.includes(optionId));
            const inCollection = options.filter(({ exists }) => exists);
            // Older classes keep their options on the class itself.
            const inline = data?.additional_options?.map((option) =>
                inCollection.some(({ id }) => id === option.id)
                    ? option
                    : {
                          ...option,
                          students: withStudents(
                              option.students,
                              refsOf(takersOf(option.id))
                          ),
                      }
            );
            this.transaction.update(snapshot.ref, {
                students: withStudents(data?.students, refsOf(takers)),
                ...(inline && { additional_options: inline }),
            });
            for (const option of inCollection) {
                this.transaction.update(option.ref, {
                    students: withStudents(
                        option.get('students'),
                        refsOf(takersOf(option.id))
                    ),
                });
            }
        }
    }
}

const dataOf = (snapshot: DocumentSnapshot): ClassDbo | undefined =>
    snapshot.data() as ClassDbo | undefined;

const studentIds = (students: Array<DocumentReference> | undefined) =>
    (students ?? []).map(({ id }) => id);

const withStudents = (
    students: Array<DocumentReference> | undefined,
    added: Array<DocumentReference>
): Array<DocumentReference> => [
    ...(students ?? []),
    ...added.filter(({ id }) => !studentIds(students).includes(id)),
];
