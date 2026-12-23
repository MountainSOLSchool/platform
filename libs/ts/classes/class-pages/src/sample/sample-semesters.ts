import type { SemesterClass } from '@sol/classes/domain';
import type { PublishedSemester } from '../lib/published-semester';

/** Everything here is made up. */
export const SAMPLE_NOW = Date.parse('2027-01-15T17:00:00Z');
export const SAMPLE_PHOTOS = 'https://photos.example/';

const easternMidnight = (day: string) => Date.parse(`${day}T05:00:00Z`);

export const sampleClass = (
    overrides: Partial<SemesterClass> = {}
): SemesterClass => ({
    id: 'sample-tracks',
    semesterId: 'winter2027',
    title: 'Animal Tracks & Signs',
    description:
        'Who walked here last night? We follow **real tracks** in the snow and work out who made them.\n\n- Make a plaster cast to take home\n- Bring boots, a hat and a water bottle',
    classType: 'Workshop',
    startMs: easternMidnight('2027-02-02'),
    endMs: easternMidnight('2027-03-09'),
    registrationEndMs: easternMidnight('2027-02-02'),
    weekday: 'Tu',
    dailyTimes: '4pm-5:30pm',
    gradeRangeStart: 2,
    gradeRangeEnd: 5,
    location: 'Sample Campus, 1 Example Road',
    thumbnailUrl: `${SAMPLE_PHOTOS}tracks.jpg`,
    cost: 120,
    paymentRange: { lowest: 90, highest: 160 },
    enrolledCount: 987,
    live: true,
    pausedForEnrollment: false,
    forInformationOnly: false,
    unitIds: ['private-unit'],
    instructors: [{ firstName: 'Privateteacher', lastName: 'Sample' }],
    ...overrides,
});

const morning = sampleClass({
    id: 'sample-morning',
    title: 'Forest Morning',
    weekday: 'Sa',
    dailyTimes: '9am-12pm',
    cost: 100,
    paymentRange: undefined,
    thumbnailUrl: `${SAMPLE_PHOTOS}forest.jpg`,
    description: 'Fire building, shelters and games in the woods.',
});
const afternoon = sampleClass({
    ...morning,
    id: 'sample-afternoon',
    title: 'Creek Afternoon',
    dailyTimes: '1pm-4pm',
    thumbnailUrl: undefined,
    description: 'Look under rocks and find out who lives in the creek.',
});

export const SAMPLE_SEMESTERS: Array<PublishedSemester> = [
    {
        id: 'winter2027',
        name: 'Winter 2027',
        isOffered: true,
        classes: [
            sampleClass(),
            sampleClass({
                id: 'sample-full',
                title: 'Campfire Cooking',
                weekday: 'M',
                pausedForEnrollment: true,
                thumbnailUrl: undefined,
            }),
            sampleClass({
                id: 'sample-closed',
                title: 'Winter Tree Detectives',
                weekday: 'W',
                startMs: easternMidnight('2027-01-06'),
                registrationEndMs: easternMidnight('2027-01-06'),
                thumbnailUrl: undefined,
            }),
            sampleClass({
                id: 'sample-ask',
                title: 'Homeschool Fridays',
                weekday: 'F',
                forInformationOnly: true,
                thumbnailUrl: undefined,
            }),
        ],
        groups: [
            {
                id: 'sample-day',
                name: 'Full Saturday',
                cost: 170,
                classes: [morning, afternoon],
            },
        ],
    },
    {
        id: 'spring2027',
        name: 'Spring 2027',
        isOffered: true,
        classes: [
            sampleClass({
                id: 'sample-spring',
                semesterId: 'spring2027',
                title: 'Wildflower Walks',
                startMs: easternMidnight('2027-04-06'),
                endMs: easternMidnight('2027-05-11'),
                registrationEndMs: easternMidnight('2027-04-06'),
                weekday: 'Tu, Th',
                gradeRangeStart: 0,
                gradeRangeEnd: 3,
                thumbnailUrl: undefined,
            }),
        ],
        groups: [],
    },
    {
        id: 'fall2026',
        name: 'Fall 2026',
        isOffered: false,
        classes: [
            sampleClass({
                id: 'sample-past',
                semesterId: 'fall2026',
                title: 'Autumn Foraging',
                startMs: easternMidnight('2026-09-14'),
                endMs: easternMidnight('2026-11-16'),
                registrationEndMs: easternMidnight('2026-09-14'),
                thumbnailUrl: undefined,
            }),
        ],
        groups: [],
    },
];
