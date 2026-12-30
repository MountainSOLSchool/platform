import {
    changeDrafts,
    gradesFor,
    type SemesterDrafts,
} from './semester-drafts';

const fire = {
    id: 'fire',
    title: '',
    unitIds: ['fire'],
    teacherId: '',
    day: '',
    audience: '',
    isAgreed: false,
    isOut: false,
};
const before: SemesterDrafts = {
    drafts: [
        { id: 'a', name: 'Draft 1', classes: [fire] },
        { id: 'b', name: 'Draft 2', classes: [] },
    ],
    pickedId: 'a',
};

describe('changeDrafts', () => {
    it("keeps both admins' changes to one class", () => {
        const to = (changes: object, drafts: SemesterDrafts = before) =>
            changeDrafts(drafts, {
                type: 'changeClass',
                draftId: 'a',
                classId: 'fire',
                to: changes,
            });
        expect(
            to({ day: 'Thu' }, to({ teacherId: 'ash' }))?.drafts[0].classes
        ).toEqual([{ ...fire, teacherId: 'ash', day: 'Thu' }]);
    });

    it('goes with one draft at a time', () => {
        const pick = (draftId: string, isPicked: boolean) =>
            changeDrafts(before, { type: 'pick', draftId, isPicked })?.pickedId;
        expect(pick('b', true)).toBe('b');
        expect(pick('a', false)).toBeUndefined();
        // Someone else moved the pick first.
        expect(pick('b', false)).toBe('a');
    });

    it('forgets the pick when that draft is deleted', () => {
        const remove = (draftId: string) =>
            changeDrafts(before, { type: 'delete', draftId });
        expect(remove('a')).toEqual({ drafts: [before.drafts[1]] });
        expect(remove('b')?.pickedId).toBe('a');
    });

    it("won't change what someone else has deleted", () => {
        expect(
            changeDrafts(before, { type: 'rename', draftId: 'c', name: 'C' })
        ).toBeUndefined();
        expect(
            changeDrafts(before, {
                type: 'changeClass',
                draftId: 'b',
                classId: 'fire',
                to: { day: 'Mon' },
            })
        ).toBeUndefined();
    });
});

describe('gradesFor', () => {
    it('reads only plain grades', () => {
        expect(gradesFor('Grades 6 to 12')).toEqual({ start: 6, end: 12 });
        expect(gradesFor(' grades K-5 ')).toEqual({ start: 0, end: 5 });
        expect(gradesFor('Grade 4')).toEqual({ start: 4, end: 4 });
        for (const unclear of [
            '',
            '6 to 12',
            'Ages 6 to 12',
            'Grades 6 to 12, or younger with a parent',
            'Grades 9 to 6',
            'Grades 6 to 14',
            'Older kids',
        ]) {
            expect(gradesFor(unclear)).toBeUndefined();
        }
    });
});
