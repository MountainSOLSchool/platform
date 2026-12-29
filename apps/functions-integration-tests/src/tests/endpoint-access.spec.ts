import {
    callFunction as callEndpoint,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FAMILY,
    PRIVATE_VALUES,
    readEndpoints,
    seedFamily,
    serveEndpoints,
    setFirestoreDoc,
} from '../utils';
import type { Endpoint, TestUser } from '../utils';

type AccessType = NonNullable<Endpoint['access']>['type'];
type EndpointWith<Type extends AccessType> = {
    name: string;
    access: Extract<NonNullable<Endpoint['access']>, { type: Type }>;
};

const endpoints = readEndpoints();
const withAccess = <Type extends AccessType>(type: Type) =>
    endpoints.filter(
        (endpoint): endpoint is EndpointWith<Type> =>
            endpoint.access?.type === type
    );
const table = <Item extends { name: string }>(items: Array<Item>) =>
    items.map((item) => [item.name, item] as const);

const { semesterId, classId, groupId, enrollmentId, studentId } = FAMILY;
const theClass = { id: classId, semesterId };

const UNIT_LINK_ID = 'unit-link';
const TEACHER_LINK_ID = 'teacher-link';

const ROLE_COLLECTIONS: Record<string, string> = {
    admin: 'admins',
    medic_admin: 'medic_admins',
    finance: 'finance_users',
};

/**
 * One realistic request per public endpoint, and the status it should get. A
 * new public endpoint fails until it's listed, so its response gets checked.
 */
const PUBLIC_REQUESTS: Record<string, [data: unknown, status: number]> = {
    availableEnrollmentClasses: [undefined, 200],
    calculateBasket: [
        {
            codes: [],
            classes: [{ ...theClass, additionalOptionIds: ['inline-option'] }],
            userCostsToClassIds: {},
        },
        200,
    ],
    classGroups: [{ query: [{ id: groupId, semesterId }] }, 200],
    // Only answers GET; class-pages.spec.ts checks the pages themselves.
    classPages: [undefined, 405],
    classes: [{ query: { semesterId } }, 200],
    classesBySemester: [[semesterId], 200],
    donate: [{}, 400],
    donateVenmo: [{}, 400],
    enrollMedic: [{ classId: 'missing' }, 404],
    fullUnitsAndPaths: [undefined, 200],
    getActiveMultiClassDiscount: [undefined, 200],
    getAgeGroupUnits: [{ ageGroup: 'mallards' }, 200],
    getEnrollmentMessages: [undefined, 200],
    getMedicClasses: [undefined, 200],
    getNewEnrollmentStatus: [undefined, 200],
    getPaymentCategories: [undefined, 200],
    getStudentCompletedUnits: [{ studentId: UNIT_LINK_ID }, 200],
    historicalSemesters: [undefined, 200],
    payment: [{}, 400],
    paymentToken: [{ anonymous: true }, 200],
    reportBrowserError: [{ message: 'Broken', page: '/', places: [] }, 200],
    semestersAvailableToEnroll: [undefined, 200],
    teacherAnswer: [{ linkId: TEACHER_LINK_ID }, 200],
};

/** Requests that ask a signed-in endpoint for another family's records. */
const SIGNED_IN_REQUESTS: Record<string, unknown> = {
    checkout: {
        checkoutId: 'someone-elses',
        children: [
            { childId: studentId, classes: [{ ...theClass, optionIds: [] }] },
        ],
        discountCodes: [],
        expectedTotal: 0,
        paymentMethod: { nonce: 'fake-valid-nonce', deviceData: '{}' },
    },
    getEnrollmentForAddendum: { enrollmentId },
    removeChild: { childId: studentId },
    priceCheckout: {
        children: [
            { childId: studentId, classes: [{ ...theClass, optionIds: [] }] },
        ],
        discountCodes: [],
    },
    saveChild: { childId: studentId, changes: {} },
    saveFamilyProgress: { going: [studentId] },
    saveFamily: { changes: {}, alsoUpdate: { address: [studentId] } },
    sendEnrollmentComment: { score: 2, comment: 'Hello' },
    signPermissions: {
        name: 'Sam Stranger',
        childIds: [studentId],
        permissions: [
            { id: 'medical', version: 1 },
            { id: 'liability', version: 1 },
        ],
    },
};

const requestWith = (path: string, value: unknown) =>
    path
        .split('.')
        .reduceRight<unknown>((inner, key) => ({ [key]: inner }), value);

/** Driven by what each endpoint declares, so new endpoints are covered too. */
describe('Endpoint access', () => {
    let server: Awaited<ReturnType<typeof serveEndpoints>>;
    let parent: TestUser;
    let stranger: TestUser;
    /** For each role, someone with every role except that one. */
    const holdersOfOtherRoles: Record<string, TestUser> = {};

    beforeAll(async () => {
        server = await serveEndpoints();
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        // Otherwise it's the switch refusing people, not who they are.
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        parent = await createTestUser('parent@test.com', 'password123');
        stranger = await createTestUser('stranger@test.com', 'password123');
        await seedFamily(parent);
        await setFirestoreDoc('student_unit_links', UNIT_LINK_ID, {
            studentId,
        });
        await setFirestoreDoc('teacher_asks', 'spring2027', {
            units: [{ unitId: 'unit-1', helps: 1, close: 0 }],
        });
        await setFirestoreDoc('teacher_links', TEACHER_LINK_ID, {
            teacher_id: 'teacher',
            semester_id: 'spring2027',
        });
        for (const role of Object.keys(ROLE_COLLECTIONS)) {
            const user = await createTestUser(
                `not-${role}@test.com`,
                'password123'
            );
            holdersOfOtherRoles[role] = user;
            await Promise.all(
                Object.entries(ROLE_COLLECTIONS)
                    .filter(([other]) => other !== role)
                    .map(([, collection]) =>
                        setFirestoreDoc(collection, `not-${role}`, {
                            userId: user.uid,
                        })
                    )
            );
        }
    });

    afterAll(() => server?.stop());

    const callFunction = (request: {
        functionName: string;
        data?: unknown;
        idToken?: string;
        address?: string;
    }) => callEndpoint<unknown>({ ...request, baseUrl: server.url });

    const statusOf = async (name: string, data: unknown, user?: TestUser) =>
        (
            await callFunction({
                functionName: name,
                data,
                idToken: user?.idToken,
            })
        ).status;

    const expectNothingPrivate = (response: unknown) => {
        const body = JSON.stringify(response);
        expect(PRIVATE_VALUES.filter((value) => body.includes(value))).toEqual(
            []
        );
    };

    it('is declared by every endpoint', () => {
        expect(endpoints.length).toBeGreaterThan(0);
        expect(
            endpoints.filter(({ access }) => !access).map(({ name }) => name)
        ).toEqual([]);
    });

    // Without these, a server that refused everyone would pass every other test.
    describe('lets the right people in', () => {
        it.each([
            ['admin', 'getCompletedUnits', { studentId }, 200],
            ['medic_admin', 'getMedicClassesAdmin', {}, 200],
            ['finance', 'getFinanceTransactions', {}, 400],
        ])('%s: %s', async (role, name, data, expectedStatus) => {
            const user = await createTestUser(
                `${role}@test.com`,
                'password123'
            );
            await setFirestoreDoc(ROLE_COLLECTIONS[role], role, {
                userId: user.uid,
            });
            expect(await statusOf(name, data, user)).toBe(expectedStatus);
        });

        it('any account: roles', async () => {
            expect(await statusOf('roles', {}, stranger)).toBe(200);
        });

        it.each(table(withAccess('studentFamily')))(
            "the student's family: %s",
            async (name, { access }) => {
                const data = requestWith(access.studentIdPath, studentId);
                expect(await statusOf(name, data, parent)).not.toBe(403);
            }
        );
    });

    it.each(table(endpoints.filter(({ access }) => access?.type !== 'public')))(
        '%s refuses anyone not signed in',
        async (name) => {
            const statuses = await Promise.all([
                statusOf(name, {}),
                statusOf(name, {}, { ...stranger, idToken: 'forged' }),
            ]);
            expect(statuses).toEqual([403, 403]);
        }
    );

    describe('restricted to a role', () => {
        it.each(table(withAccess('roles')))(
            '%s refuses someone who only has the other roles',
            async (name, { access }) => {
                const [required] = access.roles;
                const statuses = await Promise.all([
                    statusOf(name, {}, stranger),
                    statusOf(name, {}, holdersOfOtherRoles[required]),
                ]);
                expect(statuses).toEqual([403, 403]);
            }
        );
    });

    describe("restricted to a student's family", () => {
        it.each(table(withAccess('studentFamily')))(
            '%s refuses another family',
            async (name, { access }) => {
                const statuses = await Promise.all(
                    [
                        studentId,
                        [studentId],
                        `x/../${studentId}`,
                        { id: studentId },
                    ].map((value) =>
                        statusOf(
                            name,
                            requestWith(access.studentIdPath, value),
                            stranger
                        )
                    )
                );
                expect(statuses).toEqual([403, 403, 403, 403]);
            }
        );

        it.each(
            table(
                withAccess('studentFamily').filter(
                    ({ access }) => !access.allowNewStudent
                )
            )
        )('%s refuses a request that names no student', async (name) => {
            expect(await statusOf(name, {}, stranger)).toBe(403);
        });
    });

    it.each(table(withAccess('signedIn')))(
        "%s keeps another family's information private",
        async (name) => {
            const { raw } = await callFunction({
                functionName: name,
                data: SIGNED_IN_REQUESTS[name] ?? {},
                idToken: stranger.idToken,
            });
            expectNothingPrivate(raw);
        }
    );

    describe('while the new enrollment is switched off', () => {
        const newEnrollment = [
            'checkout',
            'getFamily',
            'getPermissions',
            'priceCheckout',
            'removeChild',
            'saveChild',
            'saveFamily',
            'saveFamilyProgress',
            'sendEnrollmentComment',
            'signPermissions',
        ];
        const refusal = async (name: string, user: TestUser) => {
            const { status, raw } = await callFunction({
                functionName: name,
                data: {},
                idToken: user.idToken,
            });
            const { error } = (raw ?? {}) as { error?: { status: string } };
            return { status, reason: error?.status };
        };
        const setSwitch = (setting: Record<string, unknown>) =>
            setFirestoreDoc('config', 'newEnrollment', setting);

        afterAll(() => setSwitch({ isOpen: true }));

        it('covers every endpoint only the new enrollment uses', () => {
            expect(
                endpoints
                    .filter(({ protection }) => protection?.newEnrollmentOnly)
                    .map(({ name }) => name)
                    .sort()
            ).toEqual(newEnrollment);
        });

        it.each([
            ['off', { isOpen: false }],
            ['never set', {}],
            ['set to something else', { isOpen: 'true' }],
        ])('refuses parents when it is %s', async (_, setting) => {
            await setSwitch(setting);
            for (const name of newEnrollment) {
                expect({ name, ...(await refusal(name, parent)) }).toEqual({
                    name,
                    status: 403,
                    reason: 'PERMISSION_DENIED',
                });
            }
        });

        it('still lets admins in', async () => {
            await setSwitch({ isOpen: false });
            const admin = holdersOfOtherRoles['finance'];
            expect(await statusOf('getFamily', {}, admin)).toBe(200);
            expect(await statusOf('getPermissions', {}, admin)).toBe(200);
        });

        it('is refused no longer once it is on', async () => {
            await setSwitch({ isOpen: true });
            expect(await statusOf('getFamily', {}, parent)).toBe(200);
        });
    });

    it('protects every endpoint that charges a card', () => {
        expect(
            endpoints
                .filter(({ protection }) => protection?.paymentLimit)
                .map(({ name }) => name)
                .sort()
        ).toEqual([
            'checkout',
            'donate',
            'donateVenmo',
            'enroll',
            'enrollAddendum',
            'enrollMedic',
            'payment',
        ]);
    });

    it('refuses one address after 40 payment attempts in an hour', async () => {
        const attempt = async (address: string) =>
            (await callFunction({ functionName: 'donate', data: {}, address }))
                .status;
        const statuses = [];
        for (let i = 0; i < 41; i++) {
            statuses.push(await attempt('203.0.113.9'));
        }
        expect(new Set(statuses.slice(0, 40))).toEqual(new Set([400]));
        expect(statuses[40]).toBe(429);
        expect(await attempt('203.0.113.10')).toBe(400);
    });

    it.each(table(withAccess('public')))(
        '%s is public and shows nothing private',
        async (name) => {
            expect(PUBLIC_REQUESTS).toHaveProperty(name);
            const [data, expectedStatus] = PUBLIC_REQUESTS[name];
            const { status, raw } = await callFunction({
                functionName: name,
                data,
            });
            expect(status).toBe(expectedStatus);
            expectNothingPrivate(raw);
        }
    );
});
