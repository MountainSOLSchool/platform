import type { SemesterClass } from '@sol/classes/domain';

/** The class page adds the title to its address by itself. */
export const classLink = ({ semesterId, id }: SemesterClass): string =>
    `/our-classes/${encodeURIComponent(semesterId)}/${encodeURIComponent(id)}`;
