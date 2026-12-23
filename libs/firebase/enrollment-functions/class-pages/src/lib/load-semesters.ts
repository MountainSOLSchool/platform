import type { PublishedSemester } from '@sol/classes/class-pages';
import {
    _getCategorizedClasses,
    _getSemestersAvailableToEnroll,
    _toPublicClass,
    _toPublicGroup,
} from '@sol/firebase/enrollment-functions/shared';
import { DatabaseUtility } from '@sol/firebase/database';

/**
 * One semester, past ones included so old links still work, or every semester
 * on offer when no ID is given.
 */
export async function loadSemesters(
    semesterId: string | undefined
): Promise<Array<PublishedSemester>> {
    const [offered, collection] = await Promise.all([
        _getSemestersAvailableToEnroll(),
        DatabaseUtility.getCollectionRef('semesters').then((semesters) =>
            semesters.get()
        ),
    ]);
    const offeredIds = [...new Set(offered.map(({ id }) => id))];
    // Matched against known IDs, so an address never becomes a database path.
    const known = new Map(collection.docs.map((doc) => [doc.id, doc.data()]));
    const wanted = semesterId === undefined ? offeredIds : [semesterId];

    return Promise.all(
        wanted
            .filter((id) => known.has(id))
            .map(async (id) => {
                const { classesNotInGroups, groups } =
                    await _getCategorizedClasses(id);
                return {
                    id,
                    name: known.get(id)?.['displayName'] ?? '',
                    isOffered: offeredIds.includes(id),
                    classes: classesNotInGroups.map(_toPublicClass),
                    groups: groups.map(_toPublicGroup),
                };
            })
    );
}
