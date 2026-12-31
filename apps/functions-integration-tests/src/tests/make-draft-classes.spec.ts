import type { PlannedClass, SemesterDrafts } from '@sol/classes/domain';
import type {
    MakeDraftClassesRequest,
    MakeDraftClassesResponse,
} from '@sol/ts/firebase/api-types';
import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreRef,
    getFirestoreDoc,
    listFirestoreDocs,
    serveEndpoints,
    setFirestoreDoc,
} from '../utils';

const semesterId = 'spring2027';
const planned = (changes: Partial<PlannedClass>): PlannedClass => ({
    id: 'fire',
    title: '',
    unitIds: ['fire'],
    teacherId: 'ash',
    day: 'Thu',
    audience: 'Grades 6 to 12',
    isAgreed: true,
    isOut: false,
    ...changes,
});
const CLASSES = [
    planned({}),
    planned({ id: 'maybe', isAgreed: false }),
    planned({ id: 'out', isOut: true }),
    // For Mallards and Mapaches, whose units aren't in the planner.
    planned({
        id: 'little',
        title: 'Little Ones',
        unitIds: [],
        teacherId: '',
        day: '',
        audience: 'Little ones, 4 to 6',
    }),
];

// endpoint-access.spec.ts checks that only admins get in.
describe('makeDraftClasses', () => {
    let idToken: string;
    const call = <T = unknown>(functionName: string, data: unknown) =>
        callFunction<unknown, T>({ functionName, data, idToken });
    const make = (
        classes: MakeDraftClassesRequest['classes'] | unknown,
        others: object = {}
    ) =>
        call<MakeDraftClassesResponse>('makeDraftClasses', {
            semesterId,
            draftId: 'a',
            classes,
            ...others,
        });
    const FIRE = { id: 'fire', name: 'Fire Club' };
    const LITTLE = { id: 'little', name: 'Little Ones' };
    const classes = () => listFirestoreDocs(`semesters/${semesterId}/classes`);
    const plan = (changes: Partial<SemesterDrafts> = {}) =>
        setFirestoreDoc('semester_drafts', semesterId, {
            drafts: [{ id: 'a', name: 'Draft 1', classes: CLASSES }],
            pickedId: 'a',
            ...changes,
        });
    const madeIds = (semester: SemesterDrafts | undefined, draft = 0) =>
        semester?.drafts[draft].classes.map(({ madeId }) => madeId);

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        idToken = admin.idToken;
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await setFirestoreDoc('units', 'fire', { name: 'Fire' });
        await setFirestoreDoc('teachers', 'ash', { first_name: 'Ash' });
        await setFirestoreDoc('config', 'activeSemester', { id: 'fall2026' });
        await setFirestoreDoc('semesters', 'fall2026', {
            displayName: 'Fall 2026',
        });
        await plan();
    });

    it('fills in what the draft knows, and leaves the rest', async () => {
        const { status, data } = await make([FIRE, LITTLE]);
        expect(status).toBe(200);
        const [fireId, maybe, out, littleId] = madeIds(data?.semester) ?? [];
        expect([maybe, out]).toEqual([undefined, undefined]);
        expect(await classes()).toHaveLength(2);

        const edit = async (classId: string | undefined) =>
            (
                await call<{ class: Record<string, unknown> }>(
                    'getClassForEdit',
                    { semesterId, classId }
                )
            ).data?.class;
        expect(await edit(fireId)).toMatchObject({
            name: 'Fire Club',
            unitIds: ['fire'],
            instructorIds: ['ash'],
            weekday: 'Th',
            gradeRangeStart: 6,
            gradeRangeEnd: 12,
            live: false,
            dailyTimes: '',
            startDate: '',
            endDate: '',
            registrationEndDate: '',
            location: '',
            classType: '',
            cost: 0,
            teachesNoUnits: false,
        });
        const little = await edit(littleId);
        expect(little).toMatchObject({
            name: 'Little Ones',
            instructorIds: [],
            weekday: '',
            // Those may be ages.
            gradeRangeStart: 2,
            gradeRangeEnd: 12,
            teachesNoUnits: false,
        });
        expect(little?.['unitIds']).toBeUndefined();
        expect(little?.['ageGroup']).toBeUndefined();
    });

    it("lets staff choose an age group's units later", async () => {
        const { data } = await make([LITTLE]);
        const classId = madeIds(data?.semester)?.[3];
        const { status } = await call('updateClass', {
            semesterId,
            classId,
            name: 'Little Ones',
            live: false,
            unitIds: ['ducks'],
            ageGroup: 'mallards',
        });
        expect(status).toBe(200);
        const stored = await getFirestoreDoc(
            `semesters/${semesterId}/classes`,
            `${classId}`
        );
        expect(JSON.stringify(stored)).toContain('mallards_units/ducks');
    });

    it('never makes a class twice', async () => {
        const answers = await Promise.all([
            make([FIRE]),
            make([FIRE, LITTLE]),
            make([FIRE]),
        ]);
        expect(answers.map(({ status }) => status)).toEqual([200, 200, 200]);
        const again = await make([FIRE, LITTLE]);
        expect(again.status).toBe(200);
        expect(await classes()).toHaveLength(2);
        expect(madeIds(again.data?.semester)).toContain(
            madeIds(answers[0].data?.semester)?.[0]
        );
    });

    it('remembers what was made in a copy of the draft', async () => {
        const { data } = await make([FIRE]);
        const [original] = data?.semester.drafts ?? [];
        const change = (one: object) =>
            call<{ semesters: Record<string, SemesterDrafts> }>(
                'semesterDrafts',
                {
                    semesterIds: [semesterId],
                    change: { semesterId, ...one },
                }
            );
        await change({
            type: 'add',
            draft: {
                id: 'b',
                name: 'Draft 1 copy',
                classes: original.classes.map((one) => ({
                    ...one,
                    id: `${one.id}-copy`,
                })),
            },
        });
        const picked = await change({
            type: 'pick',
            draftId: 'b',
            isPicked: true,
        });
        const { semesters } = picked.data ?? {};
        expect(madeIds(semesters?.[semesterId], 1)?.[0]).toBe(
            madeIds(data?.semester)?.[0]
        );
        const { status } = await make([{ ...FIRE, id: 'fire-copy' }], {
            draftId: 'b',
        });
        expect(status).toBe(200);
        expect(await classes()).toHaveLength(1);
    });

    it('never changes a class once it is made', async () => {
        await make([FIRE]);
        const before = await classes();
        const change = (one: object) =>
            call('semesterDrafts', {
                semesterIds: [semesterId],
                change: { semesterId, draftId: 'a', ...one },
            });
        await change({
            type: 'changeClass',
            classId: 'fire',
            to: { day: 'Mon', isOut: true },
        });
        // Taken out, but already made, so asking again is still fine.
        expect((await make([FIRE])).status).toBe(200);
        await change({ type: 'delete' });
        expect(await classes()).toEqual(before);
    });

    it('adds a semester that is missing, without opening it', async () => {
        expect(await getFirestoreDoc('semesters', semesterId)).toBeUndefined();
        const config = await listFirestoreDocs('config');
        await make([FIRE]);
        expect(
            JSON.stringify(await getFirestoreDoc('semesters', semesterId))
        ).toContain('Spring 2027');
        expect(await listFirestoreDocs('config')).toEqual(config);
    });

    it('leaves a semester that is there as it was', async () => {
        await setFirestoreDoc('semesters', semesterId, {
            displayName: 'Our Spring',
            enrollmentEmailContent: 'Hello',
        });
        const before = await getFirestoreDoc('semesters', semesterId);
        await make([FIRE]);
        expect(await getFirestoreDoc('semesters', semesterId)).toEqual(before);
    });

    it.each([
        ['removed', undefined],
        ['archived', { first_name: 'Birch', archived: true }],
    ])(
        'leaves out a missing unit and a teacher who was %s',
        async (_, left) => {
            if (left) await setFirestoreDoc('teachers', 'left', left);
            await plan({
                drafts: [
                    {
                        id: 'a',
                        name: 'Draft 1',
                        classes: [
                            planned({
                                unitIds: ['fire', 'gone'],
                                teacherId: 'left',
                            }),
                        ],
                    },
                ],
            });
            await make([FIRE]);
            const stored = JSON.stringify(await classes());
            expect(stored).toContain('units/fire');
            expect(stored).not.toMatch(/units\/gone|teachers\/left/);
        }
    );

    it('makes only agreed classes from the draft staff are going with', async () => {
        const refused = [
            await make([{ id: 'maybe', name: 'Maybe' }]),
            await make([FIRE, { id: 'out', name: 'Out' }]),
            await make([{ id: 'nothing', name: 'Nothing' }]),
            await make([FIRE], { draftId: 'b' }),
            await make([FIRE], { semesterId: 'fall2027' }),
        ];
        await plan({ pickedId: undefined });
        refused.push(await make([FIRE]));
        expect(refused.map(({ status }) => status)).toEqual(Array(6).fill(409));
        expect(await classes()).toHaveLength(0);
        expect(await getFirestoreDoc('semesters', semesterId)).toBeUndefined();
    });

    it('refuses what it does not understand', async () => {
        const statuses = (
            await Promise.all([
                call('makeDraftClasses', null),
                make(null),
                make([]),
                make([null]),
                make([{ id: 'fire', name: ' ' }]),
                make([{ id: 'fire', name: null }]),
                make([{ id: 'fire', name: 'x'.repeat(301) }]),
                make([FIRE, FIRE]),
                make([FIRE], { draftId: null }),
                make([FIRE], { semesterId: 'a/b' }),
                make([FIRE], { semesterId: null }),
            ])
        ).map(({ status }) => status);
        expect(statuses).toEqual(Array(11).fill(400));
        expect(await classes()).toHaveLength(0);
    });

    it('keeps them from families, even in the semester on offer', async () => {
        await setFirestoreDoc('config', 'activeSemester', { id: semesterId });
        await setFirestoreDoc(`semesters/${semesterId}/classes`, 'open', {
            name: 'Open Class',
            description: '',
            live: true,
            cost: 0,
            instructors: [new FirestoreRef('teachers/ash')],
            students: [],
        });
        const { data } = await make([FIRE, LITTLE]);
        const made = (madeIds(data?.semester) ?? []).filter(Boolean);
        expect(made).toHaveLength(2);

        const family = (functionName: string, request?: unknown) =>
            callFunction<unknown, unknown>({ functionName, data: request });
        const server = await serveEndpoints();
        try {
            const seen = await Promise.all([
                family('classes', { query: { semesterId } }),
                family('classesBySemester', [semesterId]),
                family('availableEnrollmentClasses'),
                family('semestersAvailableToEnroll'),
                ...['/our-classes', '/our-classes/sitemap.xml'].map(
                    async (path) => {
                        const answer = await fetch(
                            `${server.url}/classPages${path}`
                        );
                        return {
                            status: answer.status,
                            data: await answer.text(),
                        };
                    }
                ),
            ]);
            expect(seen.map(({ status }) => status)).toEqual(
                Array(6).fill(200)
            );
            for (const index of [0, 1, 4]) {
                expect(JSON.stringify(seen[index].data)).toContain(
                    'Open Class'
                );
            }
            const all = JSON.stringify(seen.map(({ data }) => data));
            for (const secret of [...made, 'Fire Club', 'Little Ones']) {
                expect(all).not.toContain(secret);
            }
            const page = await fetch(
                `${server.url}/classPages/our-classes/${semesterId}/${made[0]}/fire-club`,
                { redirect: 'manual' }
            );
            expect(page.status).toBe(404);
        } finally {
            server.stop();
        }
    });
});
