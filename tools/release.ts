#!/usr/bin/env npx tsx
/**
 * Decides what a deploy must publish, and proves that it did. Used by
 * .github/workflows/deploy-environment.yml and deploy-drift.yml.
 *
 * Each deploy is recorded as a GitHub deployment in the `live-dev` or
 * `live-prod` environment. A deploy publishes everything that changed since
 * the last record, so a cancelled, failed or superseded run loses nothing: its
 * changes are still in the next run's range. If the last deploy did not finish,
 * nobody can say which functions it reached, so the next one publishes all.
 *
 *   release.ts plan   --environment live-prod --sha <sha> [--allow-older]
 *   release.ts begin  --environment live-prod --sha <sha>
 *   release.ts deploy --project <id> --since <iso> --functions "a b" \
 *                     --alias prod --directory <built functions> \
 *                     --instance-budget 60
 *   release.ts verify --project <id> --since <iso> --functions "a b"
 *   release.ts finish --id <deployment> --state success|failure
 *   release.ts drift  --environment live-prod --sha <sha>
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const FUNCTIONS_INDEX = 'apps/functions/src/functions/index.ts';
const LIBRARY_PREFIX = 'firebase-enrollment-functions-';

/**
 * More than about 15 creates at once overruns the Cloud Functions operation
 * throttle. The API answers 409 and firebase-tools still exits 0.
 */
export const BATCH_SIZE = 15;

/** Keeps batches clear of the Cloud Functions write quota. */
export const BATCH_INTERVAL_MS = 150_000;

/**
 * Every updated function starts an instance with a CPU of its own, which stays
 * for about 15 minutes. At the project's CPU limit new revisions can't start,
 * and neither can instances for visitors, so a deploy keeps to a budget of
 * recently started instances and waits for old ones to go.
 */
export const INSTANCE_LIFETIME_MS = 16 * 60_000;
const MAX_ATTEMPTS = 4;

export interface DeployRecord {
    sha: string;
    state: string;
}

export type Scope =
    | { kind: 'since'; base: string }
    | { kind: 'everything'; reason: string }
    | { kind: 'refuse'; reason: string };

export function decideScope(options: {
    record: DeployRecord | undefined;
    sha: string;
    allowOlder: boolean;
    isAncestor: (ancestor: string, descendant: string) => boolean;
    /** Whether the environment's `.env` file differs between two commits. */
    settingsChanged: (from: string, to: string) => boolean;
}): Scope {
    const { record, sha, allowOlder, isAncestor, settingsChanged } = options;
    if (!record) {
        return { kind: 'everything', reason: 'no deploy is on record' };
    }
    const isOlder = record.sha !== sha && isAncestor(sha, record.sha);
    if (isOlder && !allowOlder) {
        return {
            kind: 'refuse',
            reason: `${sha} is older than ${record.sha}, which was deployed after it`,
        };
    }
    if (isOlder) {
        return { kind: 'everything', reason: 'this is a rollback' };
    }
    if (record.state !== 'success') {
        return {
            kind: 'everything',
            reason: `the last deploy (${record.sha}) did not finish`,
        };
    }
    if (!isAncestor(record.sha, sha)) {
        return {
            kind: 'everything',
            reason: `the last deploy (${record.sha}) came from another branch`,
        };
    }
    // A function reads its settings when it's published, and Nx doesn't connect
    // the file to any of them.
    if (settingsChanged(record.sha, sha)) {
        return { kind: 'everything', reason: 'the settings file changed' };
    }
    return { kind: 'since', base: record.sha };
}

/** `live-prod` publishes with `.env.prod`. */
export const settingsFile = (environment: string): string =>
    `.env.${environment.replace(/^live-/, '')}`;

export function parseExportedFunctions(indexSource: string): string[] {
    return indexSource
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('export'))
        .map((line) => {
            const name = /^export \{ (\w+) \} from /.exec(line)?.[1];
            if (!name) {
                throw new Error(
                    `${FUNCTIONS_INDEX} has an export the deploy can't read: ${line}`
                );
            }
            return name;
        });
}

export function functionNameOf(library: string): string {
    return library
        .slice(LIBRARY_PREFIX.length)
        .replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());
}

/** `affectedProjects` is undefined when everything must be published. */
export function selectFunctions(options: {
    exported: string[];
    allProjects: string[];
    affectedProjects: string[] | undefined;
}): string[] {
    const { exported, allProjects, affectedProjects } = options;
    if (!affectedProjects) return exported;
    const namesOf = (projects: string[]) =>
        new Set(
            projects
                .filter((project) => project.startsWith(LIBRARY_PREFIX))
                .map(functionNameOf)
        );
    const known = namesOf(allProjects);
    const affected = namesOf(affectedProjects);
    // A function whose library Nx can't be matched to is always published.
    return exported.filter((name) => affected.has(name) || !known.has(name));
}

const toOnly = (names: string[]) =>
    names.map((name) => `functions:${name}`).join(',');

export interface LiveFunction {
    name: string;
    state: string;
    updateTime: string;
    /** Whether Cloud Run sends visitors to the newest revision. */
    servesNewest: boolean;
}

export interface RunService {
    name: string;
    latestReadyRevision?: string;
    latestCreatedRevision?: string;
}

/**
 * When a new revision fails to start, Cloud Run keeps the old one serving. The
 * Functions API still reports ACTIVE and names the new revision.
 */
export function servesNewest(service: RunService | undefined): boolean {
    return (
        !!service?.latestCreatedRevision &&
        service.latestCreatedRevision === service.latestReadyRevision
    );
}

/** The runner's clock and Google's may differ a little. */
const CLOCK_SKEW_MS = 60_000;

/**
 * ACTIVE alone is not proof: a function whose update was rejected stays ACTIVE
 * on its old code, and so does one whose new revision could not start. It must
 * also have been updated since the deploy started, and serve that revision.
 * The first holds even when its code is unchanged: firebase-tools skips
 * unchanged functions, but never ones named in `--only`, as every batch does.
 */
export function findUnpublished(
    expected: string[],
    live: LiveFunction[],
    since: Date
): string[] {
    const earliest = new Date(since.getTime() - CLOCK_SKEW_MS);
    const byName = new Map(live.map((fn) => [fn.name, fn]));
    return expected.flatMap((name) => {
        const fn = byName.get(name);
        if (!fn) return [`${name} (missing)`];
        if (fn.state !== 'ACTIVE') return [`${name} (${fn.state})`];
        if (new Date(fn.updateTime) < earliest) return [`${name} (old code)`];
        if (!fn.servesNewest) return [`${name} (new code did not start)`];
        return [];
    });
}

export function describeDrift(options: {
    record: DeployRecord | undefined;
    sha: string;
    unreleased: string[];
    releaseUnderway: boolean;
}): { ok: boolean; message: string } {
    const { record, sha, unreleased, releaseUnderway } = options;
    if (record?.state === 'success' && record.sha === sha) {
        return { ok: true, message: 'Production has everything on main.' };
    }
    const what = !record
        ? 'No finished production release is on record.'
        : record.state !== 'success'
          ? `The last production release (${record.sha.slice(0, 8)}) did not finish.`
          : `${unreleased.length} merge(s) on main are not in production:\n${unreleased.join('\n')}`;
    return releaseUnderway
        ? {
              ok: true,
              message: `${what}\nA release is running or waiting for approval.`,
          }
        : {
              ok: false,
              message: `${what}\nNo release is running or waiting for approval.`,
          };
}

function run(command: string, args: string[], input?: string): string {
    return execFileSync(command, args, {
        encoding: 'utf8',
        input,
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['pipe', 'pipe', 'inherit'],
    }).trim();
}

const repo = () => `repos/${process.env['GITHUB_REPOSITORY']}`;

function isAncestor(ancestor: string, descendant: string): boolean {
    return (
        spawnSync('git', ['merge-base', '--is-ancestor', ancestor, descendant])
            .status === 0
    );
}

function lastRecord(environment: string): DeployRecord | undefined {
    const [latest] = JSON.parse(
        run('gh', [
            'api',
            `${repo()}/deployments?environment=${environment}&per_page=1`,
        ])
    ) as Array<{ id: number; sha: string }>;
    if (!latest) return undefined;
    const [status] = JSON.parse(
        run('gh', [
            'api',
            `${repo()}/deployments/${latest.id}/statuses?per_page=1`,
        ])
    ) as Array<{ state: string }>;
    return { sha: latest.sha, state: status?.state ?? 'unknown' };
}

function setState(id: string, state: string): void {
    run(
        'gh',
        ['api', `${repo()}/deployments/${id}/statuses`, '--input', '-'],
        JSON.stringify({
            state,
            log_url: `${process.env['GITHUB_SERVER_URL']}/${process.env['GITHUB_REPOSITORY']}/actions/runs/${process.env['GITHUB_RUN_ID']}`,
        })
    );
}

function output(name: string, value: string): void {
    const file = process.env['GITHUB_OUTPUT'];
    if (file) appendFileSync(file, `${name}=${value}\n`);
}

function summarize(text: string): void {
    console.log(text);
    const file = process.env['GITHUB_STEP_SUMMARY'];
    if (file) appendFileSync(file, `${text}\n\n`);
}

function nxProjects(...args: string[]): string[] {
    return JSON.parse(
        run('npx', ['nx', 'show', 'projects', '--json', ...args])
    ) as string[];
}

function plan(environment: string, sha: string, allowOlder: boolean): void {
    const scope = decideScope({
        record: lastRecord(environment),
        sha,
        allowOlder,
        isAncestor,
        settingsChanged: (from, to) =>
            run('git', [
                'diff',
                '--name-only',
                from,
                to,
                '--',
                settingsFile(environment),
            ]) !== '',
    });
    if (scope.kind === 'refuse') {
        throw new Error(
            `Refusing to deploy to ${environment}: ${scope.reason}. To roll back, run "Release to production" by hand with allow_older.`
        );
    }
    const functions = selectFunctions({
        exported: parseExportedFunctions(readFileSync(FUNCTIONS_INDEX, 'utf8')),
        allProjects: nxProjects(),
        affectedProjects:
            scope.kind === 'since'
                ? nxProjects(
                      '--affected',
                      `--base=${scope.base}`,
                      `--head=${sha}`
                  )
                : undefined,
    });
    output('functions', functions.join(' '));
    summarize(
        `**${environment}**: publishing ${functions.length} function(s) and the portal at ${sha.slice(0, 8)}, ` +
            (scope.kind === 'since'
                ? `everything changed since ${scope.base.slice(0, 8)}.`
                : `everything, because ${scope.reason}.`)
    );
}

function begin(environment: string, sha: string): void {
    const { id } = JSON.parse(
        run(
            'gh',
            ['api', `${repo()}/deployments`, '--input', '-'],
            JSON.stringify({
                ref: sha,
                environment,
                auto_merge: false,
                required_contexts: [],
                production_environment: environment === 'live-prod',
            })
        )
    ) as { id: number };
    setState(String(id), 'in_progress');
    output('id', String(id));
    output('since', new Date().toISOString());
}

async function getAll<T>(url: string, field: string): Promise<T[]> {
    const items: T[] = [];
    let pageToken = '';
    do {
        const response = await fetch(
            `${url}?pageSize=500&pageToken=${pageToken}`,
            {
                headers: {
                    Authorization: `Bearer ${process.env['GCP_TOKEN']}`,
                },
            }
        );
        if (!response.ok) {
            throw new Error(`Could not read ${url}: HTTP ${response.status}`);
        }
        const body = (await response.json()) as Record<string, unknown>;
        items.push(...((body[field] as T[] | undefined) ?? []));
        pageToken = (body['nextPageToken'] as string | undefined) ?? '';
    } while (pageToken);
    return items;
}

async function readLive(project: string): Promise<LiveFunction[]> {
    const functions = await getAll<{
        name: string;
        state: string;
        updateTime: string;
        serviceConfig?: { service?: string };
    }>(
        `https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/-/functions`,
        'functions'
    );
    const locations = new Set(
        functions.flatMap(
            ({ serviceConfig }) => serviceConfig?.service?.split('/')[3] ?? []
        )
    );
    const services = new Map(
        (
            await Promise.all(
                [...locations].map((location) =>
                    getAll<RunService>(
                        `https://run.googleapis.com/v2/projects/${project}/locations/${location}/services`,
                        'services'
                    )
                )
            )
        )
            .flat()
            .map((service) => [idOf(service.name), service])
    );
    return functions.map((fn) => ({
        name: idOf(fn.name),
        state: fn.state,
        updateTime: fn.updateTime,
        servesNewest: servesNewest(
            services.get(idOf(fn.serviceConfig?.service ?? ''))
        ),
    }));
}

const idOf = (path: string) => path.split('/').pop() ?? path;

async function verify(
    project: string,
    since: string,
    functions: string[]
): Promise<void> {
    const unpublished = findUnpublished(
        functions,
        await readLive(project),
        new Date(since)
    );
    if (unpublished.length) {
        throw new Error(
            `Not published to ${project}: ${unpublished.join(', ')}. The next deploy will publish every function.`
        );
    }
    console.log(`All ${functions.length} function(s) have the new code.`);
}

/**
 * Deploys in batches and retries only the functions that didn't make it:
 * redeploying a whole batch uses more of the quota it ran out of. The live
 * functions decide what made it, not firebase-tools' exit code, which is 0 when
 * the API rejects an update.
 */
export async function deployInBatches(options: {
    functions: string[];
    /** How many instances this deploy may have running at once. */
    instanceBudget: number;
    deploy: (only: string) => void;
    findMissing: (functions: string[]) => Promise<string[]>;
    wait: (ms: number) => Promise<void>;
    now: () => number;
}): Promise<void> {
    const { instanceBudget, deploy, findMissing, wait, now } = options;
    if (!(instanceBudget >= BATCH_SIZE)) {
        throw new Error(`The instance budget must be at least ${BATCH_SIZE}.`);
    }
    let lastStart: number | undefined;
    const started: Array<{ at: number; count: number }> = [];

    /** When there's room in the budget for `count` more instances. */
    const roomAt = (count: number): number => {
        let running = started.reduce((sum, batch) => sum + batch.count, 0);
        let at = 0;
        for (const batch of started) {
            if (running + count <= instanceBudget) break;
            running -= batch.count;
            at = batch.at + INSTANCE_LIFETIME_MS;
        }
        return at;
    };

    for (let i = 0; i < options.functions.length; i += BATCH_SIZE) {
        let remaining = options.functions.slice(i, i + BATCH_SIZE);
        for (let attempt = 1; remaining.length; attempt++) {
            if (attempt > MAX_ATTEMPTS) {
                throw new Error(
                    `Not published after ${MAX_ATTEMPTS} attempts: ${remaining.join(', ')}`
                );
            }
            while (
                started.length &&
                started[0].at + INSTANCE_LIFETIME_MS <= now()
            ) {
                started.shift();
            }
            const pause = roomAt(remaining.length) - now();
            if (pause > 0) {
                console.log(
                    `Waiting ${Math.ceil(pause / 60_000)} min for earlier instances to stop, to stay under the CPU limit.`
                );
                await wait(pause);
            }
            if (lastStart !== undefined) {
                await wait(Math.max(0, lastStart + BATCH_INTERVAL_MS - now()));
            }
            lastStart = now();
            deploy(toOnly(remaining));
            started.push({ at: now(), count: remaining.length });
            const missing = await findMissing(remaining);
            if (missing.length) {
                console.log(
                    `::warning::Attempt ${attempt}: ${missing.length} of ${remaining.length} function(s) still have old code: ${missing.join(', ')}`
                );
            }
            remaining = missing;
        }
    }
}

async function deploy(options: {
    project: string;
    alias: string;
    since: string;
    directory: string;
    functions: string[];
    instanceBudget: number;
}): Promise<void> {
    const { project, alias, since, directory, functions, instanceBudget } =
        options;
    const firebase = resolve('node_modules/.bin/firebase');
    await deployInBatches({
        functions,
        instanceBudget,
        deploy: (only) => {
            console.log(`::group::${only}`);
            spawnSync(
                firebase,
                [
                    'deploy',
                    '--only',
                    only,
                    '--project',
                    alias,
                    '--force',
                    '--token',
                    process.env['GCP_TOKEN'] ?? '',
                ],
                { cwd: directory, stdio: ['ignore', 'inherit', 'inherit'] }
            );
            console.log('::endgroup::');
        },
        findMissing: async (batch) => {
            const live = await readLive(project);
            return batch.filter(
                (name) => findUnpublished([name], live, new Date(since)).length
            );
        },
        wait: (ms) => new Promise((done) => setTimeout(done, ms)),
        now: Date.now,
    });
}

function drift(environment: string, sha: string): void {
    const record = lastRecord(environment);
    const active = ['firebase-functions-merge.yml', 'release-prod.yml'].flatMap(
        (workflow) =>
            (
                JSON.parse(
                    run('gh', [
                        'api',
                        `${repo()}/actions/workflows/${workflow}/runs?branch=main&per_page=20`,
                    ])
                ) as { workflow_runs: Array<{ status: string }> }
            ).workflow_runs.filter(({ status }) => status !== 'completed')
    );
    const { ok, message } = describeDrift({
        record,
        sha,
        unreleased: record
            ? run('git', [
                  'log',
                  '--first-parent',
                  '--format=- %h %s',
                  `${record.sha}..${sha}`,
              ])
                  .split('\n')
                  .filter(Boolean)
            : [],
        releaseUnderway: active.length > 0,
    });
    summarize(message);
    if (!ok) throw new Error('Production is behind main. See the summary.');
}

async function main(): Promise<void> {
    const [command, ...rest] = process.argv.slice(2);
    const arg = (name: string): string => {
        const value = rest[rest.indexOf(`--${name}`) + 1];
        if (!rest.includes(`--${name}`) || value === undefined) {
            throw new Error(`${command} needs --${name}`);
        }
        return value;
    };
    switch (command) {
        case 'plan':
            return plan(
                arg('environment'),
                arg('sha'),
                rest.includes('--allow-older')
            );
        case 'begin':
            return begin(arg('environment'), arg('sha'));
        case 'deploy':
            return deploy({
                project: arg('project'),
                alias: arg('alias'),
                since: arg('since'),
                directory: arg('directory'),
                instanceBudget: Number(arg('instance-budget')),
                functions: arg('functions').split(' ').filter(Boolean),
            });
        case 'verify':
            return verify(
                arg('project'),
                arg('since'),
                arg('functions').split(' ').filter(Boolean)
            );
        case 'finish':
            return setState(arg('id'), arg('state'));
        case 'drift':
            return drift(arg('environment'), arg('sha'));
        default:
            throw new Error(
                'Usage: release.ts plan|begin|deploy|verify|finish|drift [options]'
            );
    }
}

if (require.main === module) {
    main().catch((error: unknown) => {
        console.log(
            `::error::${error instanceof Error ? error.message : String(error)}`
        );
        process.exit(1);
    });
}
