import { type Concern, describeChildren } from './dashboard-view';
import { shortDay, type StaffClass } from './staff-class';

/**
 * Fall 2026 is the first semester staff are reminded about, not every older one.
 * From April 2027 the dashboard no longer loads any class from before it, so this
 * can go.
 */
const FIRST_LAST_DAY = '2026-11-01';

/**
 * Classes that ended without staff marking who learned what. That includes ones
 * marked "information only", which staff turn on to stop sign-ups.
 */
export const unmarkedUnits = (
    classes: ReadonlyArray<StaffClass>,
    today: string
): Array<Concern> =>
    classes
        .filter(
            (c) =>
                c.enrolledCount > 0 &&
                c.unitsToMark > 0 &&
                !c.unitsMarkedOn &&
                c.lastDay >= FIRST_LAST_DAY &&
                c.lastDay < today
        )
        .sort((a, b) => a.lastDay.localeCompare(b.lastDay))
        .map((c) => ({
            id: `units-${c.id}`,
            look: 'few',
            label: 'Units not marked',
            text: `${c.name} ended ${shortDay(c.lastDay)}. Mark what its ${describeChildren(c.enrolledCount)} learned.`,
            action: 'Mark units',
            path: ['/admin/units'],
            query: { semesterId: c.semesterId, classId: c.id },
        }));
