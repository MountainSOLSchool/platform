import type { StaffClass } from './staff-class';

/** For tests: a Tuesday class partway through, in winter 2027. */
export const makeClass = (change: Partial<StaffClass> = {}): StaffClass => ({
    id: 'forest',
    semesterId: 'winter2027',
    name: 'Forest Explorers',
    description: 'We learn to identify trees by bark, buds and twigs.',
    gradeRangeStart: 2,
    gradeRangeEnd: 5,
    location: 'Pavilion',
    instructors: [{ firstName: 'Robin' }, { firstName: 'Sage' }],
    weekday: 'Tu',
    dailyTimes: '10am-1pm',
    startDate: '',
    endDate: '',
    registrationEndDate: '',
    firstDay: '2027-01-12',
    lastDay: '2027-03-30',
    signUpsClose: '2027-01-11',
    minStudentSize: 5,
    maxStudentSize: 12,
    enrolledCount: 9,
    live: true,
    pausedForEnrollment: false,
    forInformationOnly: false,
    unitsToMark: 0,
    ...change,
});
