import {
    gradesFor,
    semesterAt,
    semesterOrder,
    type SemesterDrafts,
} from '@sol/classes/domain';
import { DatabaseUtility } from '@sol/firebase/database';
import { newClassDocument } from '@sol/firebase/enrollment-functions/create-class';
import { Functions, Role } from '@sol/firebase/functions';
import {
    LONGEST_CLASS_NAME,
    MOST_DRAFT_CLASSES,
    type MakeDraftClassesRequest,
    type MakeDraftClassesResponse,
    type TeachingDay,
} from '@sol/ts/firebase/api-types';

/** As the class form saves them. */
const WEEKDAYS: Record<TeachingDay, string> = {
    Mon: 'M',
    Tue: 'Tu',
    Wed: 'W',
    Thu: 'Th',
    Fri: 'F',
    Sat: 'Sa',
};

/** What the class form starts with. */
const USUAL_GRADES = { start: 2, end: 12 };

/**
 * Makes unpublished classes from the draft staff are going with. Each is marked
 * on the draft as it's made, so asking again never makes it twice.
 */
export const makeDraftClasses = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<MakeDraftClassesRequest | undefined>(async (request, response) => {
        const { semesterId, draftId, classes } = request.body.data ?? {};
        const order =
            typeof semesterId === 'string'
                ? semesterOrder(semesterId)
                : undefined;
        if (
            order === undefined ||
            typeof draftId !== 'string' ||
            !areWanted(classes)
        ) {
            response.status(400).send();
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const semester = db.collection('semesters').doc(`${semesterId}`);
        const stored = db.collection('semester_drafts').doc(semester.id);

        const made = await db.runTransaction(async (transaction) => {
            const planned = (await transaction.get(stored)).data() as
                SemesterDrafts | undefined;
            const draft = planned?.drafts.find(({ id }) => id === draftId);
            // Someone may have changed their mind since the page loaded.
            if (!planned || !draft || planned.pickedId !== draftId) {
                return undefined;
            }
            const asked = classes.map(({ id, name }) => ({
                name: name.trim(),
                planned: draft.classes.find((one) => one.id === id),
            }));
            const toMake = asked.flatMap(({ name, planned }) =>
                planned && !planned.madeId ? [{ name, planned }] : []
            );
            if (
                asked.some(({ planned }) => !planned) ||
                toMake.some(({ planned }) => !planned.isAgreed || planned.isOut)
            ) {
                return undefined;
            }
            if (!toMake.length) return planned;

            const wanted = toMake.flatMap(({ planned }) => [
                ...planned.unitIds.map((id) => db.doc(`units/${id}`)),
                ...(planned.teacherId
                    ? [db.doc(`teachers/${planned.teacherId}`)]
                    : []),
            ]);
            const [{ exists }, ...found] = await transaction.getAll(
                semester,
                ...wanted
            );
            // One may have been removed since it was put in the draft. The page
            // leaves those out too, so staff see it before they agree to this.
            const known = new Set(
                found
                    .filter((doc) => doc.exists && !doc.get('archived'))
                    .map(({ ref }) => ref.path)
            );

            if (!exists) {
                const { season, year } = semesterAt(order);
                transaction.create(semester, {
                    displayName: `${season} ${year}`,
                });
            }
            const madeIds = new Map(
                toMake.map(({ name, planned }) => {
                    const { id, unitIds, teacherId, day, audience } = planned;
                    const grades = gradesFor(audience) ?? USUAL_GRADES;
                    const newClass = semester.collection('classes').doc();
                    transaction.create(
                        newClass,
                        newClassDocument({
                            semesterId: semester.id,
                            name,
                            description: '',
                            classType: '',
                            gradeRangeStart: grades.start,
                            gradeRangeEnd: grades.end,
                            cost: 0,
                            location: '',
                            instructorIds: [teacherId].filter((id) =>
                                known.has(`teachers/${id}`)
                            ),
                            weekday: WEEKDAYS[day as TeachingDay] ?? '',
                            dailyTimes: '',
                            startDate: '',
                            endDate: '',
                            registrationEndDate: '',
                            live: false,
                            unitIds: unitIds.filter((id) =>
                                known.has(`units/${id}`)
                            ),
                        })
                    );
                    return [id, newClass.id];
                })
            );
            const marked: SemesterDrafts = {
                ...planned,
                drafts: planned.drafts.map((one) =>
                    one === draft
                        ? {
                              ...one,
                              classes: one.classes.map((aClass) => {
                                  const madeId = madeIds.get(aClass.id);
                                  return madeId
                                      ? { ...aClass, madeId }
                                      : aClass;
                              }),
                          }
                        : one
                ),
            };
            transaction.set(stored, marked);
            return marked;
        });

        if (!made) {
            response.status(409).send();
            return;
        }
        const answer: MakeDraftClassesResponse = { semester: made };
        response.send(answer);
    });

const areWanted = (
    classes: unknown
): classes is MakeDraftClassesRequest['classes'] =>
    Array.isArray(classes) &&
    classes.length > 0 &&
    classes.length <= MOST_DRAFT_CLASSES &&
    classes.every(
        (one) =>
            typeof one?.id === 'string' &&
            typeof one.name === 'string' &&
            !!one.name.trim() &&
            one.name.length <= LONGEST_CLASS_NAME
    ) &&
    new Set(classes.map(({ id }) => id)).size === classes.length;
