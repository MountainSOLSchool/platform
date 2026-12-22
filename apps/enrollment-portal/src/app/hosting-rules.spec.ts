import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface HostingRule {
    source: string;
    function?: string;
    destination?: string;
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

it('sends Apple to its file, before the rule that sends everything to the app', () => {
    const root = resolve(__dirname, '../../../..');
    const { hosting } = JSON.parse(
        readFileSync(resolve(root, 'firebase.json'), 'utf8')
    ) as { hosting: Array<{ rewrites: Array<HostingRule> }> };
    const rules = hosting[0].rewrites;
    const apple = rules.findIndex(({ source }) =>
        source.startsWith('/.well-known/apple-developer-merchantid')
    );
    expect(apple).toBeGreaterThan(-1);
    expect(apple).toBeLessThan(
        rules.findIndex(({ source }) => source === '**')
    );
    expect(
        readFileSync(
            resolve(
                root,
                `apps/enrollment-portal/src${rules[apple].destination}`
            ),
            'utf8'
        )
    ).toMatch(/^[0-9a-f]+$/);
});
