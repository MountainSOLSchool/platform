import type { PermissionVersion } from '@sol/student/domain';
import {
    describeProgress,
    expiredScreens,
    isScreenName,
    packAnswers,
} from './progress';

const now = new Date('2026-12-21T12:00:00.000Z');
const stored = {
    going: ['juniper', 'gone'],
    taking: { creek: ['juniper', 'gone'], pond: ['gone'] },
    unfinished: {
        home: {
            answers: '{"address":{"street":"12 S"}}',
            savedAt: '2026-12-20T12:00:00.000Z',
        },
        'juniper-health': {
            answers: '{"health":{}}',
            savedAt: '2026-11-01T12:00:00.000Z',
        },
    },
};

describe('progress', () => {
    it("gives back recent answers and only this family's children", () => {
        expect(describeProgress(stored, ['juniper'], now)).toEqual({
            going: ['juniper'],
            reviewed: {},
            taking: { creek: ['juniper'], pond: [] },
            unfinished: { home: { address: { street: '12 S' } } },
        });
        expect(expiredScreens(stored, now)).toEqual(['juniper-health']);
    });

    it('knows the difference between nobody chosen and nobody going', () => {
        expect(describeProgress({}, [], now).going).toBeUndefined();
        expect(describeProgress({ going: [] }, [], now).going).toEqual([]);
    });

    it('keeps a signature only while it still covers what it was for', () => {
        const permissions = [
            { id: 'medical' as const, version: 1 },
            { id: 'liability' as const, version: 2 },
        ];
        const signature = {
            name: 'Robin Alder',
            signedAt: '2026-12-01T12:00:00.000Z',
            childIds: ['juniper'],
        };
        const signatureWhen = (
            current: Array<PermissionVersion>,
            signedAt = signature.signedAt
        ) =>
            describeProgress(
                { signature: { ...signature, signedAt, permissions } },
                [],
                now,
                current
            ).signature;
        expect(signatureWhen(permissions)).toEqual(signature);
        expect(
            signatureWhen([permissions[1], { id: 'medical', version: 2 }])
        ).toBeUndefined();
        expect(signatureWhen([permissions[0]])).toBeUndefined();
        expect(
            signatureWhen(permissions, '2026-11-01T12:00:00.000Z')
        ).toBeUndefined();
    });

    it('refuses screen names and answers the page would never send', () => {
        expect(isScreenName('abc123-health')).toBe(true);
        for (const name of ['', 'a.b', 'a/b', 7, undefined]) {
            expect(isScreenName(name)).toBe(false);
        }
        expect(packAnswers({ a: 'x'.repeat(40_000) })).toBeUndefined();
        expect(packAnswers(undefined)).toBeUndefined();
    });
});
