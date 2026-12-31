import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { MODEL_FILE, RUNTIME_FILE } from './manifest';

const folder = resolve(__dirname, '../../listen');

it('names the files that are there', () => {
    const files = readdirSync(folder).filter((name) => name.endsWith('.bin'));
    expect(files.sort()).toEqual([MODEL_FILE.name, RUNTIME_FILE.name].sort());
    for (const { name, bytes } of [MODEL_FILE, RUNTIME_FILE]) {
        const data = readFileSync(resolve(folder, name));
        expect(data.length).toBe(bytes);
        const hash = createHash('sha256').update(data).digest('hex');
        expect(name).toContain(hash.slice(0, 8));
    }
});

it('runs the model with the installed version of onnxruntime-web', () => {
    // If not, run tools/slingshot-listen/prepare.py again.
    const installed = readFileSync(
        resolve(
            folder,
            '../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'
        )
    );
    const ours = gunzipSync(readFileSync(resolve(folder, RUNTIME_FILE.name)));
    expect(ours.equals(installed)).toBe(true);
});
