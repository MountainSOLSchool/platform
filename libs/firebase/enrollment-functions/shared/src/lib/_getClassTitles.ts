import { _getClasses } from './_getClasses';

/** Titles by class ID. A class deleted since is left out. */
export async function _getClassTitles(
    classes: Array<{ id: string; semesterId: string }>
): Promise<Map<string, string>> {
    const unique = new Map(classes.map((ref) => [ref.id, ref]));
    const titles = new Map<string, string>();
    await Promise.all(
        [...unique.values()].map(async (ref) => {
            try {
                const [aClass] = Object.values(await _getClasses([ref])).flat();
                if (aClass) titles.set(ref.id, aClass.title);
            } catch {
                // Deleted since they enrolled.
            }
        })
    );
    return titles;
}
