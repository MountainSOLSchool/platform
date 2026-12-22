import type { SemesterClass } from '@sol/classes/domain';

export const ORIGIN = 'https://enrollment.mountainsol.org';
export const LISTING_PATH = '/our-classes';
export const SITEMAP_PATH = `${LISTING_PATH}/sitemap.xml`;

const slug = (title: string): string =>
    title
        .normalize('NFKD')
        .replace(/[\u0300-\u036f'’]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'class';

/** The ID finds the class; the title is for people, so renaming is safe. */
export const classPath = ({ semesterId, id, title }: SemesterClass): string =>
    [
        LISTING_PATH,
        encodeURIComponent(semesterId),
        encodeURIComponent(id),
        slug(title),
    ].join('/');

/** Opens the new enrollment with this class already picked. */
export const enrollPath = ({ id }: SemesterClass): string =>
    `/enroll/classes?add=${encodeURIComponent(id)}`;
