import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import type { Access } from '@sol/firebase/functions';
import { EMULATOR_CONFIG } from './emulator-config';

export interface Endpoint {
    name: string;
    access?: Access;
    protection?: { paymentLimit?: unknown; newEnrollmentOnly?: boolean };
}

const BUNDLE = resolve(__dirname, '../../../../dist/apps/functions/main.js');

const READ_BUNDLE = `
    const functions = await import(process.argv[1]);
    const endpoints = Object.entries(functions)
        .filter(([, fn]) => fn.__endpoint?.httpsTrigger ?? fn.__endpoint?.callableTrigger)
        .map(([name, fn]) => ({ name, access: fn.access, protection: fn.protection }));
    process.stdout.write('\\n' + JSON.stringify(endpoints));
`;

/**
 * Every endpoint in the built functions bundle, with the access it declares.
 * Read from the bundle that gets deployed, so a new endpoint can't be missed.
 * It runs in its own process because Jest can't load an ES module bundle.
 */
export function readEndpoints(): Array<Endpoint> {
    const output = execFileSync(
        process.execPath,
        ['--input-type=module', '--eval', READ_BUNDLE, BUNDLE],
        { encoding: 'utf8' }
    );
    return JSON.parse(output.slice(output.lastIndexOf('\n')));
}

const SERVE_BUNDLE = `
    const { default: express } = await import('express');
    const functions = await import(process.argv[1]);
    const server = express()
        .use(express.json())
        .all('/:name', (request, response) =>
            functions[request.params.name](request, response)
        )
        .listen(0, '127.0.0.1', () => process.send(server.address().port));
`;

/**
 * Serves every endpoint from one process, against the running Firestore and
 * Auth emulators. The Functions emulator starts a process per function, so
 * calling all of them there needs about 20 GB and takes down the CI machine.
 */
export async function serveEndpoints(): Promise<{
    url: string;
    stop: () => void;
}> {
    const server: ChildProcess = spawn(
        process.execPath,
        ['--input-type=module', '--eval', SERVE_BUNDLE, BUNDLE],
        {
            stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
            env: {
                ...process.env,
                ALLOWED_ORIGINS: EMULATOR_CONFIG.origin,
                BRAINTREE_ENV: 'DEV',
                FIREBASE_AUTH_EMULATOR_HOST: EMULATOR_CONFIG.authHost,
                FIRESTORE_EMULATOR_HOST: EMULATOR_CONFIG.firestoreHost,
                FUNCTIONS_EMULATOR: 'true',
                GCLOUD_PROJECT: EMULATOR_CONFIG.projectId,
            },
        }
    );
    const [port] = await Promise.race([
        once(server, 'message'),
        once(server, 'exit').then(() => {
            throw new Error('The functions bundle did not start');
        }),
    ]);
    return { url: `http://127.0.0.1:${port}`, stop: () => server.kill() };
}
