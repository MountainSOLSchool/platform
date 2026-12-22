import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import type { Access } from '@sol/firebase/functions';

export interface Endpoint {
    name: string;
    access?: Access;
    protection?: { paymentLimit?: unknown };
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
