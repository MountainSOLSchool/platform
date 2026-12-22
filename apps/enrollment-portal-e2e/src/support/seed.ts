/**
 * Firestore/Auth seed module for the enrollment-portal Playwright e2e suite.
 *
 * Seeds the minimum a real $0-class enrollment flow needs:
 *   - config/activeSemester  -> { id }          (Semester.active())
 *   - semesters/{id}         -> { displayName }  (_getSemestersAvailableToEnroll)
 *   - semesters/{id}/classes/{freeClassId}       (a FREE, open, under-capacity class)
 *   - .../additional_options/{paidOptionId}      (a PAID add-on, subcollection)
 *   - discounts/{auto}       -> active percent discount
 *
 * All writes use the emulator REST API (emulator.ts), matching the approach in
 * apps/functions-integration-tests. The doc shapes are taken from the actual
 * repositories the functions read through:
 *   - ClassDbo:            libs/firebase/classes/class-repository/src/lib/class.repository.ts
 *   - active semester:     libs/firebase/classes/class-repository/src/lib/active-semester.repository.ts
 *   - available semesters: libs/firebase/enrollment-functions/shared/.../_getSemestersAvailableToEnroll.ts
 *   - additional options:  apps/functions-integration-tests/.../additional-options-subcollection.spec.ts
 *   - student DBO:         libs/firebase/.../_mapStudentFormToStudentDbEntry.ts (+ student-db-entry.type.ts)
 *   - enrollment DBO:      apps/functions-integration-tests/.../admin-enrollments.spec.ts
 *   - discount DBO:        libs/firebase/enrollment-functions/create-discount/.../create-discount.ts
 */

import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import {
    EMULATOR_CONFIG,
    FirestoreRef,
    FirestoreTimestamp,
    TestUser,
    addFirestoreDoc,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    deleteFirestoreCollection,
    getFirestoreDoc,
    setFirestoreDoc,
} from './emulator';

export { EMULATOR_CONFIG } from './emulator';
export type { TestUser } from './emulator';

// ─── Fixture constants (import these in specs) ──────────────────────────────

export const SEED = {
    /** Active semester id (config/activeSemester.id -> semesters/{id}). */
    semesterId: 'e2e-semester',
    semesterDisplayName: 'E2E Test Semester',

    /** FREE, open, under-capacity class. cost 0 => enroll() no-payment path. */
    freeClassId: 'e2e-free-class',
    freeClassName: 'E2E Free Class',

    /**
     * PAID ($100) open class, no add-ons. Lets the discount-code flow assert a
     * meaningful (non-$0) total drop. Cannot complete a real enrollment
     * hermetically (Braintree is required when finalTotal > 0).
     */
    paidClassId: 'e2e-paid-class',
    paidClassName: 'E2E Paid Class',
    paidClassCost: 100,

    /** PAID add-on on the free class (subcollection additional_options doc). */
    paidOptionId: 'e2e-paid-option',
    paidOptionCost: 25,
    paidOptionDescription: 'E2E Before Care 8am-9am',

    /** Active discount code (uppercased to match create-discount behaviour). */
    discountCode: 'E2ESAVE10',
    discountPercent: 10,

    /** Existing-enrollment fixture ids (seedExistingEnrollment). */
    existingStudentId: 'e2e-existing-student',
    existingStudentName: 'Existing E2E Student',

    /** Complete, up-to-date student (seedReturningStudent). */
    returningStudentId: 'e2e-returning-student',
    returningStudentName: 'Juniper Returning',
    returningStudentSchool: 'Original School',

    // ─── New-enrollment fixtures (seedClassPicker) ──────────────────────────

    slidingClassName: 'E2E Sliding Class',
    fullClassName: 'E2E Full Class',
    closedClassName: 'E2E Closed Class',
    bundleName: 'E2E Full Day',
    bundleCost: 150,
    bundleClassNames: ['E2E Morning', 'E2E Afternoon'],
    /** 20% off two or more classes of this type. */
    bundleClassType: 'E2E Day Class',

    // ─── Contact-audience fixtures (seedContactFamilies) ────────────────────
    //
    // Shaped to exercise the three behaviours the contacts page turns on:
    // sibling de-duplication, second-guardian expansion, and the inclusion of
    // families whose class is no longer listed.

    /** Listed class holding the two siblings. */
    contactsClassId: 'e2e-contacts-class',
    contactsClassName: 'E2E Contacts Class',
    /** Unlisted (live: false) class — its family must still be reachable. */
    contactsUnlistedClassId: 'e2e-contacts-unlisted-class',
    contactsUnlistedClassName: 'E2E Contacts Unlisted Class',

    /** Two siblings sharing one primary contact — they must collapse to one. */
    siblingStudentIds: ['e2e-contact-sibling-a', 'e2e-contact-sibling-b'],
    siblingPrimaryName: 'Robin Redwood',
    siblingPrimaryEmail: 'robin.redwood@e2e.test',
    /** Second guardian on the siblings — only present with the toggle on. */
    siblingSecondGuardianName: 'Sage Redwood',
    siblingSecondGuardianEmail: 'sage.redwood@e2e.test',

    /** Sole student of the unlisted class. */
    unlistedStudentId: 'e2e-contact-unlisted-student',
    unlistedPrimaryName: 'Wren Willow',
    unlistedPrimaryEmail: 'wren.willow@e2e.test',
} as const;

const futureDate = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d;
})();

const pastDate = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return d;
})();

// ─── Class doc shape (ClassDbo) ─────────────────────────────────────────────

function makeClassDoc(overrides: Record<string, unknown> = {}) {
    return {
        name: 'E2E Class',
        description: 'Seeded by the e2e suite',
        live: true,
        cost: 0,
        location: 'Room A',
        weekday: 'Monday',
        daily_times: '9:00 AM - 12:00 PM',
        class_type: 'Standard',
        grade_range_start: 1,
        grade_range_end: 12,
        thumbnailUrl: '',
        paused_for_enrollment: false,
        for_information_only: false,
        max_student_size: 12,
        min_student_size: 1,
        instructors: [],
        students: [],
        start: new FirestoreTimestamp(pastDate),
        end: new FirestoreTimestamp(futureDate),
        // Must be >= now AND live === true for getOpenForRegistration().
        registration_end_date: new FirestoreTimestamp(futureDate),
        ...overrides,
    };
}

// ─── Public API ─────────────────────────────────────────────────────────────

/** Wipe Auth + Firestore emulators. Call before each spec/run. */
/** What `config/newEnrollment` is for: who can use /enroll. */
export async function switchNewEnrollment(isOpen: boolean): Promise<void> {
    await setFirestoreDoc('config', 'newEnrollment', { isOpen });
}

export async function clearAll(): Promise<void> {
    await clearAuthEmulator();
    await clearFirestoreEmulator();
}

/**
 * Delete all enrollment_draft docs. The enrollment flow autosaves a per-user
 * draft (update-enrollment-draft) as the form is filled; on the next sign-in it
 * is reloaded and shows a "previous session" banner that changes the Student
 * Selection UI. Since these suites reuse a small set of fixed users across
 * tests, clear drafts before each test so every flow starts clean.
 * Draft doc location: enrollment_draft/{userId} (_deleteEnrollmentDraft.ts).
 */
export async function clearEnrollmentDrafts(): Promise<void> {
    // Dev has no emulator REST surface, so it goes through the Admin SDK.
    // This used to be a no-op on dev, reasoning that recreating the user each
    // run left no stale draft — true across runs, but not within one, where an
    // earlier spec's completed enrollment leaves a draft for the same uid that
    // only a Firestore trigger clears. That was #295. Imported lazily so an
    // emulator run never loads firebase-admin.
    if (process.env['E2E_TARGET'] === 'dev') {
        const { clearDevEnrollmentDrafts } = await import('./seed-admin');
        await clearDevEnrollmentDrafts();
        return;
    }
    await deleteFirestoreCollection('enrollment_draft');
}

/**
 * Seed the active semester, a FREE open under-capacity class, a PAID additional
 * option on that class, and one active discount code. After this, the class is
 * returned by currentSemester / availableEnrollmentClasses and enroll() takes
 * the no-payment ($0) path when no add-on is selected.
 */
export async function seedBaseFixtures(): Promise<void> {
    await switchNewEnrollment(true);
    // Active semester pointer + semester doc (needs displayName).
    await setFirestoreDoc('config', 'activeSemester', { id: SEED.semesterId });
    await setFirestoreDoc('config', 'otherSemestersAvailableToEnroll', {
        list: [],
    });
    await setFirestoreDoc('semesters', SEED.semesterId, {
        displayName: SEED.semesterDisplayName,
    });

    // FREE class (cost 0), open for registration, under capacity, empty roster.
    await setFirestoreDoc(
        `semesters/${SEED.semesterId}/classes`,
        SEED.freeClassId,
        makeClassDoc({
            name: SEED.freeClassName,
            cost: 0,
            students: [],
        })
    );

    // PAID class (cost 100), open for registration, under capacity. Drives the
    // discount-code flow where a 10% code is a meaningful $100 -> $90 drop.
    await setFirestoreDoc(
        `semesters/${SEED.semesterId}/classes`,
        SEED.paidClassId,
        makeClassDoc({
            name: SEED.paidClassName,
            cost: SEED.paidClassCost,
            students: [],
        })
    );

    // PAID additional option (subcollection doc). Only adds cost when its id is
    // passed in additionalOptionIdsByClassId, so the base class stays $0.
    await setFirestoreDoc(
        `semesters/${SEED.semesterId}/classes/${SEED.freeClassId}/additional_options`,
        SEED.paidOptionId,
        {
            description: SEED.paidOptionDescription,
            cost: SEED.paidOptionCost,
            students: [],
        }
    );

    // Active percent discount. DiscountRepository.get() matches on `code`.
    // create-discount uppercases codes, so seed the uppercased value.
    await addFirestoreDoc('discounts', {
        code: SEED.discountCode,
        type: 'percent',
        active: true,
        percent: SEED.discountPercent,
    });
}

/**
 * The kinds of class the picker treats differently: sliding price, full,
 * closed for registration, and two sold together for less.
 */
export async function seedClassPicker(): Promise<void> {
    const classes = `semesters/${SEED.semesterId}/classes`;
    await setFirestoreDoc(
        classes,
        'e2e-sliding',
        makeClassDoc({
            name: SEED.slidingClassName,
            cost: 100,
            payment_range_lowest: 60,
            payment_range_highest: 140,
            grade_range_start: 2,
            grade_range_end: 4,
        })
    );
    await setFirestoreDoc(
        classes,
        'e2e-full',
        makeClassDoc({
            name: SEED.fullClassName,
            paused_for_enrollment: true,
            max_student_size: 0,
        })
    );
    await setFirestoreDoc(
        classes,
        'e2e-closed',
        makeClassDoc({
            name: SEED.closedClassName,
            registration_end_date: new FirestoreTimestamp(pastDate),
        })
    );
    const ids = ['e2e-morning', 'e2e-afternoon'];
    await Promise.all(
        ids.map((id, index) =>
            setFirestoreDoc(
                classes,
                id,
                makeClassDoc({
                    name: SEED.bundleClassNames[index],
                    cost: 100,
                    class_type: SEED.bundleClassType,
                    grade_range_start: 6,
                })
            )
        )
    );
    await setFirestoreDoc(`semesters/${SEED.semesterId}/groups`, 'e2e-day', {
        name: SEED.bundleName,
        cost: SEED.bundleCost,
        classIds: ids,
        classes: ids.map((id) => new FirestoreRef(`${classes}/${id}`)),
    });
    await addFirestoreDoc('discounts', {
        code: 'E2EDAYS',
        type: 'buy-x-class-type-percent',
        active: true,
        percent: 20,
        minimum: 2,
        classTypes: [SEED.bundleClassType],
    });
}

/**
 * Seed a student owned by `uid` whose last review is >2 years old, so
 * _doesStudentInfoRequireReview() returns true (drives the "info out of date"
 * review prompt). Pair with an enrollment for the same uid+student via
 * seedExistingEnrollment so getCurrentUserCompletedEnrollments finds it.
 */
export async function seedStaleStudent(uid: string): Promise<string> {
    const threeYearsAgo = new Date();
    threeYearsAgo.setFullYear(threeYearsAgo.getFullYear() - 3);

    await setFirestoreDoc('students', SEED.existingStudentId, {
        first_name: 'Existing',
        last_name: 'E2E Student',
        birth_date: '2015-01-01',
        code_word: 'seed',
        primary_email: 'parent@e2e.test',
        primary_first_name: 'Parent',
        primary_last_name: 'E2E',
        primary_phone: '555-0100',
        ok_to_photograph: true,
        ok_use_name_photographs: true,
        ok_deet_bugspray: false,
        ok_natural_bugspray: false,
        ok_sunscreen: true,
        pronouns: 'they/them',
        tshirt_size: 'M',
        student_email: '',
        student_phone: '',
        student_address: '123 Test St',
        student_city: 'Testville',
        student_state: 'CO',
        student_zip: '80000',
        school: 'Test School',
        emergency_contacts: [],
        authorized_pick_up_contacts: [],
        guardians: [],
        allergies: '',
        medications: [],
        weightPounds: 80,
        heightFeet: 4,
        heightInches: 6,
        has_life_threatening_allergies: false,
        authorized_to_administer_meds: true,
        medical_notes: '',
        insurance_company: 'Test Insurance',
        insurance_id: 'INS-001',
        does_not_have_insurance: false,
        doctor: 'Dr. Test',
        doctor_phone: '555-0300',
        parent_notes: '',
        // ISO string field read by _doesStudentInfoRequireReview. >2yr => stale.
        last_reviewed_student_info_timestamp: threeYearsAgo.toISOString(),
    });

    return SEED.existingStudentId;
}

/**
 * Seed a completed ('enrolled') enrollment for `uid` on the free class. Used to
 * drive the addendum flow and to satisfy getCurrentUserCompletedEnrollments
 * (e.g. so a stale student is recognized as previously enrolled).
 */
export async function seedExistingEnrollment(uid: string): Promise<string> {
    const oldTimestamp = new Date();
    oldTimestamp.setFullYear(oldTimestamp.getFullYear() - 3);

    return addFirestoreDoc('enrollment', {
        userId: uid,
        studentName: SEED.existingStudentName,
        studentId: SEED.existingStudentId,
        contactEmail: 'parent@e2e.test',
        finalCost: 0,
        discountIds: [],
        discounts: [],
        classes: [{ id: SEED.freeClassId, semesterId: SEED.semesterId }],
        additionalOptionIdsByClassId: {},
        status: 'enrolled',
        transactionId: '',
        releaseSignatures: [],
        timestamp: new FirestoreTimestamp(oldTimestamp),
    });
}

/**
 * Seed a complete, recently reviewed student plus the enrollment that makes it
 * selectable by `uid`. Specs that edit the student call this again to reset it.
 */
export async function seedReturningStudent(uid: string): Promise<void> {
    const [firstName, lastName] = SEED.returningStudentName.split(' ');
    const threeYearsAgo = new Date();
    threeYearsAgo.setFullYear(threeYearsAgo.getFullYear() - 3);
    const contact = (name: string, relationship: string) => ({
        first_name: name,
        last_name: '',
        relationship,
        phone: '555-010-0100',
        email: 'parent@e2e.test',
        resides_with_student: true,
    });

    await setFirestoreDoc('students', SEED.returningStudentId, {
        first_name: firstName,
        last_name: lastName,
        birth_date: '2015-06-15T12:00:00.000Z',
        code_word: 'seed',
        primary_email: 'parent@e2e.test',
        primary_first_name: 'Parent',
        primary_last_name: lastName,
        primary_phone: '555-010-0100',
        ok_to_photograph: true,
        ok_use_name_photographs: true,
        ok_deet_bugspray: false,
        ok_natural_bugspray: true,
        ok_sunscreen: true,
        pronouns: 'they/them',
        tshirt_size: 'M',
        student_email: '',
        student_phone: '',
        student_address: '123 Test St',
        student_city: 'Testville',
        student_state: 'WV',
        student_zip: '26505',
        school: SEED.returningStudentSchool,
        emergency_contacts: [
            contact('Aunt May', 'Aunt'),
            contact('Uncle Ben', 'Uncle'),
        ],
        authorized_pick_up_contacts: [],
        guardians: [contact('Parent Returning', 'Parent')],
        allergies: '',
        medications: [],
        weightPounds: 80,
        heightFeet: 4,
        heightInches: 6,
        has_life_threatening_allergies: false,
        authorized_to_administer_meds: 'No',
        medical_notes: '',
        insurance_company: 'Test Insurance',
        insurance_id: 'INS-001',
        does_not_have_insurance: false,
        doctor: 'Dr. Test',
        doctor_phone: '555-030-0300',
        parent_notes: '',
        last_reviewed_student_info_timestamp: new Date().toISOString(),
    });

    await setFirestoreDoc('enrollment', 'e2e-returning-enrollment', {
        userId: uid,
        studentName: SEED.returningStudentName,
        studentId: SEED.returningStudentId,
        contactEmail: 'parent@e2e.test',
        finalCost: 0,
        discountIds: [],
        discounts: [],
        classes: [{ id: SEED.freeClassId, semesterId: SEED.semesterId }],
        additionalOptionIdsByClassId: {},
        status: 'enrolled',
        transactionId: '',
        releaseSignatures: [],
        // Older than every "recently enrolled" contact window (contacts.spec.ts).
        timestamp: new FirestoreTimestamp(threeYearsAgo),
    });
}

/**
 * Two brothers and sisters for `uid`. They share everything except who may
 * pick them up. Returns their ids.
 */
export async function seedSiblings(
    uid: string
): Promise<{ juniper: string; wren: string }> {
    const contact = (name: string, relationship: string, phone: string) => ({
        first_name: name,
        last_name: '',
        relationship,
        phone,
        email: '',
    });
    const child = (firstName: string, pickup: string, reviewed: string) => ({
        first_name: firstName,
        last_name: 'Alder',
        birth_date: '2015-06-15T12:00:00.000Z',
        school: 'Sample Elementary',
        primary_first_name: 'Robin',
        primary_last_name: 'Alder',
        primary_email: 'robin@e2e.test',
        primary_phone: '(304) 555-0142',
        student_address: '12 Sample St',
        student_city: 'Morgantown',
        student_state: 'WV',
        student_zip: '26505',
        guardians: [
            {
                ...contact('Robin Alder', 'Mother', '(304) 555-0142'),
                email: 'robin@e2e.test',
                resides_with_student: true,
            },
        ],
        code_word: 'heron',
        authorized_pick_up_contacts: [
            contact(pickup, 'Friend', '(304) 555-0117'),
        ],
        emergency_contacts: [
            contact('May Alder', 'Aunt', '(304) 555-0118'),
            contact('Ben Finch', 'Neighbor', '(304) 555-0163'),
        ],
        doctor: 'Dr. Sample',
        doctor_phone: '(304) 555-0190',
        insurance_company: 'Sample Health',
        insurance_id: 'S-1',
        does_not_have_insurance: false,
        medications: [],
        allergies: 'Bees',
        has_life_threatening_allergies: true,
        last_reviewed_student_info_timestamp: reviewed,
    });
    const ids = { juniper: `${uid}-juniper`, wren: `${uid}-wren` };
    const now = new Date();
    await setFirestoreDoc(
        'students',
        ids.juniper,
        child('Juniper', 'Pat Rowan', now.toISOString())
    );
    await setFirestoreDoc(
        'students',
        ids.wren,
        child('Wren', 'Grandpa Joe', new Date(0).toISOString())
    );
    for (const studentId of Object.values(ids)) {
        await setFirestoreDoc('enrollment', `enrollment-${studentId}`, {
            userId: uid,
            studentId,
            studentName: 'Earlier Enrollment',
            status: 'enrolled',
            classes: [],
            discounts: [],
            finalCost: 0,
            timestamp: new FirestoreTimestamp(new Date(0)),
        });
    }
    return ids;
}

/** Everything `seedSiblings` leaves for the parent to answer. */
const ANSWERED = {
    pronouns: 'she/her',
    tshirt_size: 'M',
    heightFeet: 4,
    heightInches: 0,
    weightPounds: 61,
    authorized_to_administer_meds: 'No',
    medical_notes: '',
    ok_sunscreen: true,
    ok_natural_bugspray: true,
    ok_deet_bugspray: false,
    ok_to_photograph: false,
    ok_use_name_photographs: false,
};

/** Leaves a child from `seedSiblings` with nothing left to ask. */
export async function answerEverything(
    studentId: string,
    { yearsSinceReview = 0 } = {}
): Promise<void> {
    await setFirestoreDoc('students', studentId, {
        ...(await getFirestoreDoc(`students/${studentId}`)),
        ...ANSWERED,
        last_reviewed_student_info_timestamp: new Date(
            Date.now() - yearsSinceReview * 366 * 86_400_000
        ).toISOString(),
    });
}

/** An extra class of our own, so filling it can't disturb other specs. */
export async function seedClass(
    id: string,
    overrides: Record<string, unknown>
): Promise<void> {
    await setFirestoreDoc(
        `semesters/${SEED.semesterId}/classes`,
        id,
        makeClassDoc(overrides)
    );
}

/**
 * Fixtures for the admin contact-lists page: two siblings on a listed class who
 * share a primary contact (and carry a second guardian), plus one family whose
 * only class is unlisted.
 *
 * Both classes are extra rather than reused: the enrollment specs select
 * classes by name, so additional classes don't disturb them, and keeping the
 * rosters separate means an enrollment run can't shift a contact assertion.
 */
export async function seedContactFamilies(): Promise<void> {
    const [siblingA, siblingB] = SEED.siblingStudentIds;
    const [primaryFirst, primaryLast] = SEED.siblingPrimaryName.split(' ');
    const [guardianFirst, guardianLast] =
        SEED.siblingSecondGuardianName.split(' ');
    const [unlistedFirst, unlistedLast] = SEED.unlistedPrimaryName.split(' ');

    for (const [id, firstName] of [
        [siblingA, 'Ada'],
        [siblingB, 'Abel'],
    ] as const) {
        await setFirestoreDoc('students', id, {
            first_name: firstName,
            last_name: primaryLast,
            primary_first_name: primaryFirst,
            primary_last_name: primaryLast,
            primary_email: SEED.siblingPrimaryEmail,
            guardians: [
                {
                    first_name: primaryFirst,
                    last_name: primaryLast,
                    relationship: 'Parent',
                    phone: '555-0100',
                    email: SEED.siblingPrimaryEmail,
                },
                {
                    first_name: guardianFirst,
                    last_name: guardianLast,
                    relationship: 'Parent',
                    phone: '555-0101',
                    email: SEED.siblingSecondGuardianEmail,
                },
            ],
        });
    }

    await setFirestoreDoc('students', SEED.unlistedStudentId, {
        first_name: 'Wilder',
        last_name: unlistedLast,
        primary_first_name: unlistedFirst,
        primary_last_name: unlistedLast,
        primary_email: SEED.unlistedPrimaryEmail,
        guardians: [],
    });

    await setFirestoreDoc(
        `semesters/${SEED.semesterId}/classes`,
        SEED.contactsClassId,
        makeClassDoc({
            name: SEED.contactsClassName,
            cost: 0,
            students: SEED.siblingStudentIds.map((id) => studentRef(id)),
        })
    );

    // live: false — the class no longer appears anywhere families can see, but
    // the people who enrolled in it are still people you need to email.
    await setFirestoreDoc(
        `semesters/${SEED.semesterId}/classes`,
        SEED.contactsUnlistedClassId,
        makeClassDoc({
            name: SEED.contactsUnlistedClassName,
            cost: 0,
            live: false,
            students: [studentRef(SEED.unlistedStudentId)],
        })
    );
}

/**
 * Create an Auth-emulator user and return {uid, idToken, email}. Thin wrapper
 * over createTestUser so specs only import from seed.ts.
 */
export async function createUser(
    email: string,
    password: string
): Promise<TestUser> {
    return createTestUser(email, password);
}

/** Seed an admins doc so `uid` passes admin-only function role checks. */
export async function seedAdmin(user: TestUser): Promise<void> {
    await setFirestoreDoc('admins', user.uid, {
        userId: user.uid,
        email: user.email,
    });
}

/** Convenience: a student reference for building roster fixtures. */
export function studentRef(studentId: string): FirestoreRef {
    return new FirestoreRef(`students/${studentId}`);
}

// ─── Addendum enrollment id handoff (global-setup -> spec) ───────────────────
//
// seedExistingEnrollment() generates an auto-id we can't know statically, and
// the addendum route needs it (/classes/enrollment/addendum/:enrollmentId).
// global-setup writes it to a gitignored file under test-results/ which the
// addendum spec reads back, keeping the id out of source while still shared.

const ADDENDUM_ID_FILE = join(
    __dirname,
    '..',
    '..',
    'test-results',
    'addendum-enrollment-id.txt'
);

export function writeAddendumEnrollmentId(id: string): void {
    mkdirSync(dirname(ADDENDUM_ID_FILE), { recursive: true });
    writeFileSync(ADDENDUM_ID_FILE, id, 'utf8');
}

export function readAddendumEnrollmentId(): string {
    return readFileSync(ADDENDUM_ID_FILE, 'utf8').trim();
}
