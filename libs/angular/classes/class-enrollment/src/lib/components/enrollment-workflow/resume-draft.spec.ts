import { Enrollment, StudentForm } from '@sol/student/domain';
import { applyDraft, reapplyStudentEdits } from './resume-draft';

const enrollment = (overrides: Partial<Enrollment> = {}): Enrollment => ({
    selectedClasses: [],
    userCostsToSelectedClassIds: {},
    additionalOptionIdsByClassId: {},
    discountCodes: [],
    isSignedUpForSolsticeEmails: false,
    isStudentNew: undefined,
    releaseSignatures: [],
    student: undefined,
    ...overrides,
});

const oldPick = { id: 'old', semesterId: 's' };
const newPick = { id: 'new', semesterId: 's' };

describe('applyDraft', () => {
    it('restores the draft when no classes were picked', () => {
        expect(
            applyDraft(enrollment(), {
                selectedClasses: [oldPick],
                isStudentNew: true,
            })
        ).toMatchObject({ selectedClasses: [oldPick], isStudentNew: true });
    });

    it('keeps classes, prices and options picked in this session', () => {
        const picked = {
            selectedClasses: [newPick],
            userCostsToSelectedClassIds: { new: 40 },
            additionalOptionIdsByClassId: { new: ['early'] },
        };
        expect(
            applyDraft(enrollment(picked), {
                selectedClasses: [oldPick],
                userCostsToSelectedClassIds: { old: 10 },
                additionalOptionIdsByClassId: { old: ['late'] },
                discountCodes: ['SAVE'],
            })
        ).toMatchObject({ ...picked, discountCodes: ['SAVE'] });
    });

    it('keeps the student chosen while the draft was being looked up', () => {
        const chosen = { isStudentNew: false, student: { id: 'now' } };
        expect(
            applyDraft(enrollment(chosen), {
                isStudentNew: true,
                student: { firstName: 'Earlier' },
                discountCodes: ['SAVE'],
            })
        ).toMatchObject({ ...chosen, discountCodes: ['SAVE'] });
    });

    it('does not leak the comparison copy into the enrollment', () => {
        expect(
            applyDraft(enrollment(), { studentBeforeEdits: { id: 'a' } })
        ).not.toHaveProperty('studentBeforeEdits');
    });
});

describe('reapplyStudentEdits', () => {
    const before: Partial<StudentForm> = {
        id: 'a',
        school: 'Old',
        pronouns: 'they/them',
        guardians: [
            {
                guardianName: 'P',
                guardianRelationship: 'Parent',
                guardianPhone: '1',
                guardianEmail: 'p@e.test',
            },
        ],
    };

    it('keeps edits and takes newer server values for the rest', () => {
        expect(
            reapplyStudentEdits(
                { ...before, pronouns: 'she/her' },
                {
                    student: { ...before, school: 'New' },
                    studentBeforeEdits: before,
                }
            )
        ).toEqual({ ...before, school: 'New', pronouns: 'she/her' });
    });

    it('keeps a field the parent cleared', () => {
        expect(
            reapplyStudentEdits(before, {
                student: { ...before, guardians: [] },
                studentBeforeEdits: before,
            }).guardians
        ).toEqual([]);
    });

    it.each([
        ['there is no draft', undefined],
        ['the draft predates edit tracking', { student: { id: 'a' } }],
        [
            'the draft is about another student',
            { student: { id: 'b' }, studentBeforeEdits: { id: 'b' } },
        ],
        [
            'the comparison copy is of another student',
            { student: { id: 'a' }, studentBeforeEdits: { id: 'b' } },
        ],
    ])('uses the server copy when %s', (_, draft) => {
        expect(reapplyStudentEdits(before, draft)).toBe(before);
    });
});
