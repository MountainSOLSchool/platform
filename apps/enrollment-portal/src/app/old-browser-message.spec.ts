import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const page = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
const [, script] = /<script>([\s\S]*?)<\/script>/.exec(page) ?? [];

const isShownWith = (objectFunctions: object): boolean => {
    document.body.innerHTML = /<body[^>]*>([\s\S]*)<script>/.exec(page)![1];
    new Function('Object', script)(objectFunctions);
    return !document.getElementById('browser-too-old')!.hidden;
};

describe('the message for browsers that are too old', () => {
    it('shows only when the browser cannot run the site', () => {
        expect(isShownWith({})).toBe(true);
        expect(isShownWith({ hasOwn: () => true })).toBe(false);
    });

    it('is written in JavaScript those browsers can read', () => {
        const code = script.replace(/\/\/.*/g, '');
        expect(code).not.toMatch(
            /=>|`|\?\.|\?\?|\b(?:const|let|class|async)\b/
        );
    });
});
