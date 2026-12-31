import { writeInvitation } from './invitation-email';
import { makeClass } from './make-class.test-helper';

const TODAY = '2026-12-28';
const trees = makeClass({
    name: 'Winter Trees',
    dailyTimes: '4pm-5:30pm',
    firstDay: '2027-01-04',
    description:
        '**No leaves?** No problem! See [our site](https://x.test).\n\n- Bring boots',
});
const write = (classes = [trees], address = '1 School Road', today = TODAY) =>
    writeInvitation(classes, 'Winter 2027', address, today);

it("writes an invitation from the class's own words, without Markdown", () => {
    const { subject, text } = write();
    expect(subject).toBe('Mountain SOL Winter 2027 classes start next week!');
    expect(text).toContain(
        [
            'Winter Trees',
            'Tuesdays, 4pm-5:30pm, starting Jan 5. Grades 2 to 5.',
            'No leaves? No problem! See our site. Bring boots',
        ].join('\n')
    );
    expect(text).toContain("we'll take you off the list");
    expect(text).toContain('Mountain SOL School\n1 School Road');
});

it('marks the address as missing when nobody saved one', () => {
    expect(write([trees], '').text).toContain('[our mailing address]');
});

it('keeps whole sentences of a long description', () => {
    const sentence = 'We learn to build a fire in the rain. ';
    const { text } = write([
        makeClass({ ...trees, description: sentence.repeat(20) }),
    ]);
    const kept = text.split('\n').find((line) => line.startsWith('We learn'))!;
    expect(kept.length).toBeLessThanOrEqual(260);
    expect(kept.endsWith('in the rain.')).toBe(true);
});

it.each([
    ['2027-01-04', 'start this week'],
    ['2027-01-03', 'start next week'],
    ['2026-12-15', 'start the week of Jan 4'],
])('on %s says classes %s', (today, expected) => {
    expect(write([trees], '', today).subject).toContain(expected);
});

it('stays vague when classes start in different weeks', () => {
    const later = makeClass({ firstDay: '2027-01-18' });
    expect(write([trees, later]).subject).toContain('start soon');
});
