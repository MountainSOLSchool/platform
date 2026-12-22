import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface HostingRule {
    source: string;
    function?: string;
}

/** Hosting looks at its rules before the app gets to see the address. */
it.each(['/enroll', '/classes'])(
    'leaves %s to the app, not the function of that name',
    (page) => {
        const { hosting } = JSON.parse(
            readFileSync(
                resolve(__dirname, '../../../../firebase.json'),
                'utf8'
            )
        ) as { hosting: { rewrites: Array<HostingRule> } };
        const sentToFunctions = [hosting]
            .flat()
            .flatMap(({ rewrites }) => rewrites)
            .filter((rule) => rule.function)
            .map(({ source }) => source);
        expect(sentToFunctions.length).toBeGreaterThan(0);
        expect(sentToFunctions).not.toContain(page);
    }
);
