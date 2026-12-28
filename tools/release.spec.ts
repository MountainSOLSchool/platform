// Run: npx tsx --test tools/release.spec.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
    BATCH_INTERVAL_MS,
    BATCH_SIZE,
    decideScope,
    deployInBatches,
    describeDrift,
    findUnpublished,
    functionNameOf,
    INSTANCE_LIFETIME_MS,
    parseExportedFunctions,
    selectFunctions,
    servesNewest,
    settingsFile,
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
    allowOlder = false,
    settingsChanged: (from: string, to: string) => boolean = () => false
) => decideScope({ record, sha, allowOlder, isAncestor, settingsChanged });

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

    it('publishes everything when the settings changed since the last deploy', () => {
        // Changed in b, whose own deploy was cancelled.
        const changed = (from: string, to: string) =>
            from === 'a' && to !== 'a';
        const last = { sha: 'a', state: 'success' };
        assert.equal(scope(last, 'c', false, changed).kind, 'everything');
        assert.equal(scope(last, 'a', false, changed).kind, 'since');
    });

    it('knows where each environment keeps its settings', () => {
        for (const environment of ['live-dev', 'live-prod']) {
            assert.ok(existsSync(settingsFile(environment)));
        }
    });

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
        'firebase-enrollment-functions-example',
    ];

    it('takes affected functions, and any it cannot match to a library', () => {
        assert.deepEqual(
            selectFunctions({
                exported,
                allProjects,
                affectedProjects: [
                    'firebase-enrollment-functions-get-family',
                    'firebase-enrollment-functions-example',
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

describe('deployInBatches', () => {
    const names = (count: number) =>
        Array.from({ length: count }, (_, i) => `f${i}`);

    /** `failures[name]` is how many times deploying that function fails. */
    async function run(
        functions: string[],
        failures: Record<string, number> = {},
        instanceBudget = 1000
    ) {
        let clock = 0;
        const deploys: Array<{ at: number; names: string[] }> = [];
        const failed = new Set<string>();
        await deployInBatches({
            functions,
            instanceBudget,
            deploy: (only) => {
                const batch = only
                    .split(',')
                    .map((name) => name.replace('functions:', ''));
                deploys.push({ at: clock, names: batch });
                batch.forEach((name) => {
                    failed.delete(name);
                    if (failures[name]) {
                        failures[name]--;
                        failed.add(name);
                    }
                });
                clock += 60_000;
            },
            findMissing: async (batch) =>
                batch.filter((name) => failed.has(name)),
            wait: async (ms) => {
                clock += ms;
            },
            now: () => clock,
        });
        return deploys;
    }

    it('deploys every function, in batches far enough apart', async () => {
        const deploys = await run(names(31));
        assert.deepEqual(
            deploys.map((deploy) => deploy.names.length),
            [BATCH_SIZE, BATCH_SIZE, 1]
        );
        assert.deepEqual(
            deploys.flatMap((deploy) => deploy.names),
            names(31)
        );
        assert.deepEqual(
            deploys.map((deploy) => deploy.at),
            [0, BATCH_INTERVAL_MS, 2 * BATCH_INTERVAL_MS]
        );
    });

    it('retries only the functions that failed, after a wait', async () => {
        const deploys = await run(names(16), { f3: 2, f7: 1 });
        assert.deepEqual(
            deploys.slice(1).map((deploy) => deploy.names),
            [['f3', 'f7'], ['f3'], ['f15']]
        );
        assert.equal(deploys[1].at, BATCH_INTERVAL_MS);
    });

    it('gives up on a function that never starts', async () => {
        await assert.rejects(run(names(2), { f1: 99 }), /f1/);
    });

    it('does nothing when there is nothing to publish', async () => {
        assert.deepEqual(await run([]), []);
    });

    /** The most instances running at once, if each lasts its full lifetime. */
    const peak = (deploys: Awaited<ReturnType<typeof run>>) =>
        Math.max(
            ...deploys.map(({ at }) =>
                deploys
                    .filter(
                        (other) =>
                            other.at <= at &&
                            other.at + INSTANCE_LIFETIME_MS > at
                    )
                    .reduce((sum, other) => sum + other.names.length, 0)
            )
        );
    const minutes = (deploys: Awaited<ReturnType<typeof run>>) =>
        (deploys.at(-1)?.at ?? 0) / 60_000 + 1;

    it('keeps a full release within its budget, retries included', async () => {
        const without = await run(names(94));
        assert.ok(peak(without) > 88, 'the old pace went over the limit');

        const deploys = await run(names(94), { f70: 1, f93: 2 }, 60);
        assert.ok(peak(deploys) <= 60);
        assert.equal(new Set(deploys.flatMap(({ names }) => names)).size, 94);
        // The access token and the job both last about an hour.
        assert.ok(minutes(deploys) < 40, `${minutes(deploys)} minutes`);
    });

    it('does not slow down a small release', async () => {
        assert.deepEqual(await run(names(32), {}, 60), await run(names(32)));
    });

    it('refuses a budget no batch fits in', async () => {
        await assert.rejects(run(names(1), {}, 10), /budget/);
        await assert.rejects(run(names(1), {}, NaN), /budget/);
    });
});

describe('servesNewest', () => {
    it('is false when the new revision failed to start', () => {
        // What Cloud Run showed after the CPU quota ran out.
        const service = {
            name: 'getpaymentcategories',
            latestCreatedRevision: 'getpaymentcategories-00011-rat',
            latestReadyRevision: 'getpaymentcategories-00008-cer',
        };
        assert.equal(servesNewest(service), false);
        assert.equal(
            servesNewest({
                ...service,
                latestReadyRevision: service.latestCreatedRevision,
            }),
            true
        );
        assert.equal(servesNewest(undefined), false);
    });
});

describe('findUnpublished', () => {
    const since = new Date('2026-12-22T00:00:00Z');
    const live = [
        {
            name: 'ok',
            state: 'ACTIVE',
            updateTime: '2026-12-22T00:01:00.123456789Z',
            servesNewest: true,
        },
        {
            name: 'stale',
            state: 'ACTIVE',
            updateTime: '2026-12-21T23:50:00Z',
            servesNewest: true,
        },
        {
            name: 'notStarted',
            state: 'ACTIVE',
            updateTime: '2026-12-22T00:01:00Z',
            servesNewest: false,
        },
        {
            name: 'broken',
            state: 'FAILED',
            updateTime: '2026-12-22T00:01:00Z',
            servesNewest: true,
        },
    ];

    it('catches missing, failed and still-old functions', () => {
        assert.deepEqual(
            findUnpublished(
                ['ok', 'stale', 'notStarted', 'broken', 'gone'],
                live,
                since
            ),
            [
                'stale (old code)',
                'notStarted (new code did not start)',
                'broken (FAILED)',
                'gone (missing)',
            ]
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
                servesNewest: true,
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
