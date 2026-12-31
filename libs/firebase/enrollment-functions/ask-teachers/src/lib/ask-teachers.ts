import { semesterOrder } from '@sol/classes/domain';
import { DatabaseUtility } from '@sol/firebase/database';
import { Functions, Role } from '@sol/firebase/functions';
import {
    LONGEST_TEACHING_IDEA,
    TEACHING_DAYS,
    TEACHING_REPLIES,
    type AskTeachersRequest,
    type AskTeachersResponse,
    type TeachingAnswer,
} from '@sol/ts/firebase/api-types';

const MOST_UNITS = 100;

/**
 * What staff are asking teachers about a semester, and what each one said.
 * Holds no student details: the page works out who needs each unit.
 */
export const askTeachers = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<AskTeachersRequest | undefined>(async (request, response) => {
        const { semesterId, units, said } = request.body.data ?? {};
        if (
            typeof semesterId !== 'string' ||
            semesterOrder(semesterId) === undefined ||
            (units !== undefined && !areUnits(units)) ||
            (said !== undefined && !isSaid(said))
        ) {
            response.status(400).send();
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const { docs } = await db.collection('teachers').get();
        const teachers = docs.filter((teacher) => !teacher.get('archived'));
        if (said && !teachers.some(({ id }) => id === said.teacherId)) {
            response.status(400).send();
            return;
        }

        const stored = db.collection('teacher_asks').doc(semesterId);
        // So two admins writing down answers at once both keep theirs.
        const ask = await db.runTransaction(async (transaction) => {
            const current = await transaction.get(stored);
            const answers: Record<string, TeachingAnswer> = {
                ...current.get('answers'),
            };
            if (said) {
                const { teacherId, answer } = said;
                if (isEmpty(answer)) delete answers[teacherId];
                else answers[teacherId] = tidy(answer);
            }
            const next = {
                units: units ?? (current.get('units') as string[]) ?? [],
                answers,
            };
            if (units || said) transaction.set(stored, next);
            return next;
        });

        const page: AskTeachersResponse = {
            units: ask.units,
            teachers: teachers
                .map((teacher) => ({
                    id: teacher.id,
                    firstName: teacher.get('first_name') ?? '',
                    lastName: teacher.get('last_name') ?? '',
                    ...(ask.answers[teacher.id] && {
                        answer: ask.answers[teacher.id],
                    }),
                }))
                .sort((a, b) =>
                    `${a.firstName} ${a.lastName}`.localeCompare(
                        `${b.firstName} ${b.lastName}`
                    )
                ),
        };
        response.send(page);
    });

const isId = (id: unknown): boolean =>
    typeof id === 'string' && /^[\w-]+$/.test(id);

const areUnits = (units: unknown): boolean =>
    Array.isArray(units) &&
    units.length > 0 &&
    units.length <= MOST_UNITS &&
    units.every(isId) &&
    new Set(units).size === units.length;

const isSaid = (said: Partial<AskTeachersRequest['said']>): boolean =>
    isId(said?.teacherId) && isAnswer(said?.answer);

const isAnswer = (answer: Partial<TeachingAnswer> | undefined): boolean =>
    !!answer?.replies &&
    typeof answer.replies === 'object' &&
    Object.keys(answer.replies).length <= MOST_UNITS &&
    Object.entries(answer.replies).every(
        ([unitId, reply]) => isId(unitId) && TEACHING_REPLIES.includes(reply)
    ) &&
    Array.isArray(answer.days) &&
    answer.days.every((day) => TEACHING_DAYS.includes(day)) &&
    typeof answer.idea === 'string' &&
    answer.idea.length <= LONGEST_TEACHING_IDEA;

const isEmpty = ({ replies, days, idea }: TeachingAnswer): boolean =>
    !Object.keys(replies).length && !days.length && !idea.trim();

const tidy = ({ replies, days, idea }: TeachingAnswer): TeachingAnswer => ({
    replies: { ...replies },
    days: TEACHING_DAYS.filter((day) => days.includes(day)),
    idea: idea.trim(),
});
