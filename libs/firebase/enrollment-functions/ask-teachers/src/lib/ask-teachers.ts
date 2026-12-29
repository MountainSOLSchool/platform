import { randomBytes } from 'node:crypto';
import { semesterOrder } from '@sol/classes/domain';
import { DatabaseUtility } from '@sol/firebase/database';
import { Functions, Role } from '@sol/firebase/functions';
import type {
    AskedUnit,
    AskTeachersRequest,
    AskTeachersResponse,
} from '@sol/ts/firebase/api-types';

const MOST_UNITS = 100;

/**
 * What teachers are asked about a semester, and what they've said. Each teacher
 * gets a private link per semester, which `teacherAnswer` opens without signing
 * in, so it's a random value. Deleting its document turns it off.
 */
export const askTeachers = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<AskTeachersRequest | undefined>(async (request, response) => {
        const { semesterId, units: newUnits } = request.body.data ?? {};
        if (
            typeof semesterId !== 'string' ||
            semesterOrder(semesterId) === undefined ||
            (newUnits !== undefined && !areUnits(newUnits))
        ) {
            response.status(400).send();
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const asked = db.collection('teacher_asks').doc(semesterId);
        const allLinks = db.collection('teacher_links');

        // One transaction, so two admins can't give a teacher two links.
        const answer = await db.runTransaction(
            async (transaction): Promise<AskTeachersResponse> => {
                const [ask, links, { docs }] = await Promise.all([
                    transaction.get(asked),
                    transaction.get(
                        allLinks.where('semester_id', '==', semesterId)
                    ),
                    transaction.get(db.collection('teachers')),
                ]);
                const units: Array<AskedUnit> =
                    newUnits?.map(({ unitId, helps, close }) => ({
                        unitId,
                        helps,
                        close,
                    })) ??
                    ask.get('units') ??
                    [];
                if (!units.length) return { units, teachers: [] };

                if (newUnits) transaction.set(asked, { units });
                const linkOf = new Map(
                    links.docs.map((link) => [link.get('teacher_id'), link])
                );
                const teachers = docs
                    .filter((teacher) => !teacher.get('archived'))
                    .map((teacher) => {
                        const link = linkOf.get(teacher.id);
                        const linkId =
                            link?.id ?? randomBytes(16).toString('base64url');
                        if (!link) {
                            transaction.create(allLinks.doc(linkId), {
                                teacher_id: teacher.id,
                                semester_id: semesterId,
                            });
                        }
                        const answer = link?.get('answer');
                        return {
                            id: teacher.id,
                            firstName: teacher.get('first_name') ?? '',
                            lastName: teacher.get('last_name') ?? '',
                            linkId,
                            ...(answer && { answer }),
                        };
                    })
                    .sort((a, b) =>
                        `${a.firstName} ${a.lastName}`.localeCompare(
                            `${b.firstName} ${b.lastName}`
                        )
                    );
                return { units, teachers };
            }
        );
        response.send(answer);
    });

const isCount = (value: unknown): boolean =>
    Number.isInteger(value) && Number(value) >= 0;

const areUnits = (units: unknown): boolean =>
    Array.isArray(units) &&
    units.length > 0 &&
    units.length <= MOST_UNITS &&
    units.every(
        (unit) =>
            typeof unit?.unitId === 'string' &&
            /^[\w-]+$/.test(unit.unitId) &&
            isCount(unit.helps) &&
            isCount(unit.close)
    ) &&
    new Set(units.map(({ unitId }) => unitId)).size === units.length;
