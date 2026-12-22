// Run: npx tsx --test tools/release.spec.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    decideScope,
    describeDrift,
    findUnpublished,
    functionNameOf,
    parseExportedFunctions,
    selectFunctions,
    toBatches,
} from './release';

// main is a → b → c. `x` is on another branch.
const order = ['a', 'b', 'c'];
const isAncestor = (ancestor: string, descendant: string) =>
    order.includes(ancestor) &&
    order.includes(descendant) &&
    order.indexOf(ancestor) <= order.indexOf(descendant);
const scope = (
    record: { sha: string; state: string } | undefined,
    sha: string,
    allowOlder = false
) => decideScope({ record, sha, allowOlder, isAncestor });

describe('decideScope', () => {
    it('covers merges whose own deploy was cancelled', () => {
        // b's run was cancelled, so the record is still a.
        assert.deepEqual(scope({ sha: 'a', state: 'success' }, 'c'), {
            kind: 'since',
            base: 'a',
        });
    });

    it('publishes everything when nothing is on record', () => {
        assert.equal(scope(undefined, 'c').kind, 'everything');
    });

    for (const state of ['in_progress', 'failure', 'unknown']) {
        it(`publishes everything after a deploy left ${state}`, () => {
            // Even a revert, whose net diff is empty, must overwrite it.
            assert.equal(scope({ sha: 'b', state }, 'c').kind, 'everything');
            assert.equal(scope({ sha: 'b', state }, 'b').kind, 'everything');
        });
    }

    it('publishes everything after a trial from another branch', () => {
        assert.equal(
            scope({ sha: 'x', state: 'success' }, 'c').kind,
            'everything'
        );
    });

    it('refuses to replace a newer version, finished or not', () => {
        assert.equal(scope({ sha: 'c', state: 'success' }, 'b').kind, 'refuse');
        assert.equal(scope({ sha: 'c', state: 'failure' }, 'b').kind, 'refuse');
    });

    it('publishes everything on a deliberate rollback', () => {
        assert.equal(
            scope({ sha: 'c', state: 'success' }, 'b', true).kind,
            'everything'
        );
    });
});

describe('selectFunctions', () => {
    const exported = ['getFamily', 'classes', 'orphan'];
    const allProjects = [
        'enrollment-portal',
        'firebase-enrollment-functions-shared',
        'firebase-enrollment-functions-get-family',
        'firebase-enrollment-functions-classes',
        'firebase-enrollment-functions-current-semester',
    ];

    it('takes affected functions, and any it cannot match to a library', () => {
        assert.deepEqual(
            selectFunctions({
                exported,
                allProjects,
                affectedProjects: [
                    'firebase-enrollment-functions-get-family',
                    'firebase-enrollment-functions-current-semester',
                    'firebase-enrollment-functions-shared',
                ],
            }),
            ['getFamily', 'orphan']
        );
    });

    it('takes every exported function when everything is published', () => {
        assert.deepEqual(
            selectFunctions({
                exported,
                allProjects,
                affectedProjects: undefined,
            }),
            exported
        );
    });
});

describe('function names', () => {
    it('matches library names to exports', () => {
        assert.equal(
            functionNameOf(
                'firebase-enrollment-functions-on-successful-enroll-delete-draft'
            ),
            'onSuccessfulEnrollDeleteDraft'
        );
    });

    it('reads every export in the real entry point', () => {
        const source = readFileSync(
            'apps/functions/src/functions/index.ts',
            'utf8'
        );
        assert.equal(
            parseExportedFunctions(source).length,
            source.match(/^export/gm)?.length
        );
    });

    it('fails on an export it cannot read instead of skipping it', () => {
        assert.throws(() => parseExportedFunctions("export * from './x';"));
    });
});

describe('toBatches', () => {
    it('keeps every function', () => {
        const names = Array.from({ length: 31 }, (_, i) => `f${i}`);
        const batches = toBatches(names);
        assert.equal(batches.length, 3);
        assert.deepEqual(
            batches.flatMap((batch) => batch.split(',')),
            names.map((name) => `functions:${name}`)
        );
    });

    it('is empty when there is nothing to publish', () => {
        assert.deepEqual(toBatches([]), []);
    });
});

describe('findUnpublished', () => {
    const since = new Date('2026-12-22T00:00:00Z');
    const live = [
        {
            name: 'ok',
            state: 'ACTIVE',
            updateTime: '2026-12-22T00:01:00.123456789Z',
        },
        { name: 'stale', state: 'ACTIVE', updateTime: '2026-12-21T23:50:00Z' },
        { name: 'broken', state: 'FAILED', updateTime: '2026-12-22T00:01:00Z' },
    ];

    it('catches missing, failed and still-old functions', () => {
        assert.deepEqual(
            findUnpublished(['ok', 'stale', 'broken', 'gone'], live, since),
            ['stale (old code)', 'broken (FAILED)', 'gone (missing)']
        );
    });
});

describe('findUnpublished clock skew', () => {
    it('allows for a small difference between clocks', () => {
        const live = [
            {
                name: 'fn',
                state: 'ACTIVE',
                updateTime: '2026-12-21T23:59:30Z',
            },
        ];
        assert.deepEqual(
            findUnpublished(['fn'], live, new Date('2026-12-22T00:00:00Z')),
            []
        );
    });
});

describe('describeDrift', () => {
    const drift = (
        record: { sha: string; state: string } | undefined,
        releaseUnderway: boolean
    ) =>
        describeDrift({
            record,
            sha: 'c',
            unreleased: ['- b fix'],
            releaseUnderway,
        }).ok;

    it('passes when production matches main', () => {
        assert.equal(drift({ sha: 'c', state: 'success' }, false), true);
    });

    it('passes while a release is running or waiting', () => {
        assert.equal(drift({ sha: 'a', state: 'success' }, true), true);
    });

    it('fails when merges have no release on the way', () => {
        assert.equal(drift({ sha: 'a', state: 'success' }, false), false);
        assert.equal(drift({ sha: 'c', state: 'failure' }, false), false);
        assert.equal(drift(undefined, false), false);
    });
});
