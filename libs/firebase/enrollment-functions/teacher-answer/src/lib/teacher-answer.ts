import { DatabaseUtility } from '@sol/firebase/database';
import { Functions } from '@sol/firebase/functions';
import {
    LONGEST_TEACHING_IDEA,
    TEACHING_DAYS,
    TEACHING_REPLIES,
    type AskedUnit,
    type TeacherAnswerRequest,
    type TeacherAnswerResponse,
    type TeachingAnswer,
} from '@sol/ts/firebase/api-types';

/** What one teacher is asked, by their private link. Saves their answer when given one. */
export const teacherAnswer = Functions.endpoint
    .publicAccess(
        "Teachers open this by private link; it shows only their first name, units, how many students need each, and the teacher's own answer."
    )
    .handle<TeacherAnswerRequest | undefined>(async (request, response) => {
        const { linkId, answer } = request.body.data ?? {};
        if (typeof linkId !== 'string' || !/^[\w-]+$/.test(linkId)) {
            response.status(404).send();
            return;
        }
        if (answer !== undefined && !isAnswer(answer)) {
            response.status(400).send();
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const link = await db.collection('teacher_links').doc(linkId).get();
        if (!link.exists) {
            response.status(404).send();
            return;
        }
        const semesterId: string = link.get('semester_id');
        const [teacher, ask] = await db.getAll(
            db.collection('teachers').doc(link.get('teacher_id')),
            db.collection('teacher_asks').doc(semesterId)
        );
        if (!teacher.exists || teacher.get('archived') || !ask.exists) {
            response.status(404).send();
            return;
        }

        const units: Array<AskedUnit> = ask.get('units');
        const saved = answer && tidy(answer, units);
        if (saved) {
            await link.ref.update({ answer: saved, answered_at: new Date() });
        }

        const current: TeachingAnswer | undefined = saved ?? link.get('answer');
        const page: TeacherAnswerResponse = {
            firstName: teacher.get('first_name') ?? '',
            semesterId,
            units,
            ...(current && { answer: current }),
        };
        response.send(page);
    });

const isAnswer = (answer: Partial<TeachingAnswer>): answer is TeachingAnswer =>
    !!answer?.replies &&
    typeof answer.replies === 'object' &&
    Object.values(answer.replies).every((reply) =>
        TEACHING_REPLIES.includes(reply)
    ) &&
    Array.isArray(answer.days) &&
    answer.days.every((day) => TEACHING_DAYS.includes(day)) &&
    typeof answer.idea === 'string' &&
    answer.idea.length <= LONGEST_TEACHING_IDEA;

/** Staff may have stopped asking about a unit while the page was open. */
const tidy = (
    { replies, days, idea }: TeachingAnswer,
    units: ReadonlyArray<AskedUnit>
): TeachingAnswer => ({
    replies: Object.fromEntries(
        units.flatMap(({ unitId }) =>
            Object.hasOwn(replies, unitId) ? [[unitId, replies[unitId]]] : []
        )
    ),
    days: TEACHING_DAYS.filter((day) => days.includes(day)),
    idea: idea.trim(),
});
