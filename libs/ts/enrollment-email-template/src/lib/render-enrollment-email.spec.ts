import {
    previewEnrollmentEmail,
    renderEnrollmentEmail,
    type EmailEnrollmentClass,
    type RenderEnrollmentEmailInput,
} from './render-enrollment-email';

const aClass = (
    changes: Partial<EmailEnrollmentClass> = {}
): EmailEnrollmentClass => ({
    title: 'Creek Explorers',
    semesterId: 'winter',
    baseCost: 100,
    isExistingClass: false,
    options: [],
    weekday: 'Tu, Th',
    dailyTimes: '4pm-5:30pm',
    // Late evening Eastern, so already the next day in UTC.
    startMs: Date.parse('2027-01-13T03:30:00Z'),
    endMs: Date.parse('2027-03-05T04:59:00Z'),
    location: 'Maple Park',
    ...changes,
});

const render = (changes: Partial<RenderEnrollmentEmailInput> = {}) =>
    renderEnrollmentEmail({
        studentName: 'Fern Alder',
        transactionId: 'abc123',
        finalCost: 100,
        discounts: [],
        classes: [aClass()],
        semesters: [{ id: 'winter', name: 'Winter 2027' }],
        costAdjustment: 0,
        isAddendum: false,
        ...changes,
    });

const inOrder = (text: string, parts: Array<string>) => {
    const places = parts.map((part) => text.indexOf(part));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
};

it('says when and where, above the receipt, in Eastern time', () => {
    const { html, text } = render();
    expect(html).toContain(
        '<b>Creek Explorers</b><br>Tuesdays and Thursdays, 4pm-5:30pm<br>Jan 12 to Mar 4<br>Maple Park</p>'
    );
    expect(text).toContain(
        'Creek Explorers\nTuesdays and Thursdays, 4pm-5:30pm\nJan 12 to Mar 4\nMaple Park\n'
    );
    for (const version of [html, text]) {
        inOrder(version, [
            'When and where',
            'Maple Park',
            "Here's your receipt",
        ]);
    }
});

it('covers every class, with the bundle discount still in the receipt', () => {
    const { html, text } = render({
        classes: [
            aClass(),
            aClass({ title: 'Pond Life', weekday: 'F', location: 'The Barn' }),
        ],
        discounts: [{ description: 'Water bundle', amount: 20 }],
    });
    for (const version of [html, text]) {
        inOrder(version, [
            'Maple Park',
            'Pond Life',
            'Fridays, 4pm-5:30pm',
            'The Barn',
            'Water bundle',
        ]);
    }
});

it('says which classes are new when some were added later', () => {
    const { html, text } = render({
        isAddendum: true,
        classes: [
            aClass({ isExistingClass: true }),
            aClass({ title: 'Pond Life' }),
        ],
    });
    expect(html).toContain('<b>Creek Explorers</b> (already enrolled)<br>');
    expect(html).toContain('<b>Pond Life</b> (new)<br>');
    expect(text).toContain('Creek Explorers (already enrolled)\nTuesdays');
    expect(text).toContain('Pond Life (new)\nTuesdays');
});

it('keeps what is due first when paying by check', () => {
    const { html, text } = render({
        check: {
            total: 100,
            payTo: 'Mountain SOL',
            mailTo: '1 Main St',
            dueOn: '2027-01-05',
            isShared: false,
        },
    });
    for (const version of [html, text]) {
        inOrder(version, [
            'Check due by',
            'When and where',
            'Maple Park',
            'Nothing has been paid yet',
        ]);
    }
});

it.each<[string, Partial<EmailEnrollmentClass>, string]>([
    ['place', { location: undefined }, '4pm-5:30pm<br>Jan 12 to Mar 4</p>'],
    ['times', { dailyTimes: '' }, 'Tuesdays and Thursdays<br>Jan 12'],
    ['days', { weekday: undefined }, '</b><br>4pm-5:30pm<br>Jan 12'],
    ['dates', { startMs: 0, endMs: 0 }, '4pm-5:30pm<br>Maple Park</p>'],
    [
        'usable days',
        { weekday: 3 as unknown as string },
        '</b><br>4pm-5:30pm<br>Jan 12',
    ],
])('leaves out a missing line: %s', (_, changes, expected) => {
    const { html, text } = render({ classes: [aClass(changes)] });
    expect(html).toContain(expected);
    expect(html + text).not.toMatch(/undefined|null|NaN|Invalid/);
});

it('leaves out the whole section when nothing is known', () => {
    const { html, text } = render({
        classes: [
            aClass({
                weekday: undefined,
                dailyTimes: undefined,
                startMs: undefined,
                endMs: undefined,
                location: undefined,
            }),
        ],
    });
    expect(html + text).not.toContain('When and where');
    expect(html).toContain('Creek Explorers');
});

it('escapes what people typed', () => {
    const typed = '<img src=x> & co';
    const { html, text } = render({
        studentName: typed,
        classes: [
            aClass({
                title: typed,
                weekday: typed,
                dailyTimes: typed,
                location: typed,
                options: [{ description: typed, cost: 5 }],
            }),
        ],
        discounts: [{ description: typed, amount: 5 }],
        semesters: [{ id: 'winter', name: typed }],
        attachments: [{ name: typed, url: 'https://example.com/a.pdf' }],
        addClassUrl: 'https://example.com/add',
    });
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x&gt; &amp; co');
    expect(text).toContain(typed);
});

it('shows staff the section in the preview', () => {
    const { html } = previewEnrollmentEmail({
        semesterName: 'Winter 2027',
        enrollmentEmailContent: '',
    });
    expect(html).toContain('Wednesdays, 4pm-5:30pm<br>Jan 13 to Mar 3<br>');
});
