import { sendToForm } from './send-to-form';

const group = {
    name: 'Sam Sample',
    email: 'sam@example.com',
    phone: '304-555-0117',
    organization: 'Sample Middle School',
    address: '1 Sample Road',
    questions: 'Can you visit?',
    videos: '5 or more',
};

const answer = (changes: Partial<Response> = {}) =>
    jest.spyOn(globalThis, 'fetch').mockImplementation(
        async (url) =>
            ({
                ok: true,
                status: 200,
                url: String(url),
                ...changes,
            }) as Response
    );

afterEach(() => jest.restoreAllMocks());

it('sends every answer to its own question', async () => {
    const fetch = answer();
    await sendToForm(group);
    const body = fetch.mock.calls[0][1]?.body as URLSearchParams;
    expect([...body.values()]).toEqual(Object.values(group));
    expect(body.get('entry.2030344816')).toBe('sam@example.com');
});

it.each([
    ['refused', { ok: false, status: 400 }],
    ['closed', { url: 'https://docs.google.com/forms/d/e/other/closedform' }],
])('fails when it is %s, without repeating the answers', async (_, given) => {
    answer(given);
    const message = await sendToForm(group).catch((error) => error.message);
    expect(message).toMatch(/^Google Form refused a registration \(\d+\)$/);
});
