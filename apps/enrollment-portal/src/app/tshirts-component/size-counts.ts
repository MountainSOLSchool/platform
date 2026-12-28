import { TSHIRT_SIZES } from '@sol/student/domain';

export interface SizeCount {
    size: string;
    count: number;
}

export const sizeOf = ({ size }: { size?: string | null }): string =>
    size?.trim() || 'No size';

/** Every student is in one row, so the counts add up to the whole list. */
export function countSizes(
    students: ReadonlyArray<{ size?: string | null }>
): Array<SizeCount> {
    const counts = new Map<string, number>(
        TSHIRT_SIZES.map((size) => [size, 0])
    );
    for (const student of students) {
        const row = sizeOf(student);
        counts.set(row, (counts.get(row) ?? 0) + 1);
    }
    return [...counts].map(([size, count]) => ({ size, count }));
}
