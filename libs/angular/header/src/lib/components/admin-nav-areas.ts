export interface NavPage {
    label: string;
    /** A page in the portal. */
    path?: string;
    /** A page somewhere else, opened in a new tab. */
    href?: string;
}

export interface NavArea {
    label: string;
    icon: string;
    /** With one page, the area is just a link to it. */
    pages: ReadonlyArray<NavPage>;
}

export interface StaffAccess {
    isAdmin: boolean;
    isMedicAdmin: boolean;
    isFinance: boolean;
}

type Limited<T> = T & { only?: keyof StaffAccess };

/** Pages need admin access unless they say otherwise, as their routes do. */
const AREAS: ReadonlyArray<
    Omit<NavArea, 'pages'> & { pages: ReadonlyArray<Limited<NavPage>> }
> = [
    {
        label: 'Dashboard',
        icon: 'dashboard',
        pages: [{ label: 'Dashboard', path: '/admin' }],
    },
    {
        label: 'Classes',
        icon: 'school',
        pages: [
            { label: 'Manage Classes', path: '/admin/classes/management' },
            { label: 'Two-Year Map', path: '/admin/two-year-map' },
            { label: 'Ask Teachers', path: '/admin/ask-teachers' },
            { label: 'Semester Draft', path: '/admin/semester-draft' },
            { label: 'Class Forms & Contacts', path: '/admin/report' },
            { label: 'Class Calendar', path: '/calendar/classes' },
        ],
    },
    {
        label: 'Students',
        icon: 'people',
        pages: [
            { label: 'Student Info Sheets', path: '/admin/students' },
            { label: 'Student Units', path: '/admin/units' },
            { label: 'Family Contact Lists', path: '/admin/contacts' },
            { label: 'T-shirt Sizes', path: '/admin/t-shirts' },
        ],
    },
    {
        label: 'Enrollment',
        icon: 'how_to_reg',
        pages: [
            { label: 'Enrollments', path: '/admin/enrollments' },
            { label: 'Discounts', path: '/admin/discounts' },
            { label: 'Enrollment Messages', path: '/admin/messages' },
            { label: 'Permissions', path: '/admin/permissions' },
        ],
    },
    {
        label: 'Money',
        icon: 'payments',
        pages: [
            { label: 'Checks', path: '/admin/checks' },
            { label: 'Finance', path: '/admin/finance', only: 'isFinance' },
            { label: 'Payment Categories', path: '/admin/payment-categories' },
        ],
    },
    {
        label: 'Medic',
        icon: 'medical_services',
        pages: [
            {
                label: 'Manage Medic Classes',
                path: '/medic/admin/classes',
                only: 'isMedicAdmin',
            },
            {
                label: 'Medic Enrollments',
                path: '/medic/admin/enrollments',
                only: 'isMedicAdmin',
            },
        ],
    },
    {
        label: 'Admin Guide',
        icon: 'menu_book',
        pages: [
            {
                // Redirects to docs.mountainsol.org once #259 lands.
                label: 'Admin Guide',
                href: 'https://mountainsolschool.github.io/platform/',
            },
        ],
    },
];

const CREATE: ReadonlyArray<
    Limited<{ label: string; icon: string; path: string }>
> = [
    {
        label: 'New class',
        icon: 'school',
        path: '/admin/classes/management/create',
    },
    {
        label: 'New discount',
        icon: 'local_offer',
        path: '/admin/discounts/create',
    },
    {
        label: 'New medic class',
        icon: 'medical_services',
        path: '/medic/admin/classes/create',
        only: 'isMedicAdmin',
    },
];

const allowed = <T extends NavPage>(
    pages: ReadonlyArray<Limited<T>>,
    access: StaffAccess
) => pages.filter(({ href, only }) => href || access[only ?? 'isAdmin']);

export const navAreasFor = (access: StaffAccess): Array<NavArea> =>
    AREAS.map((area) => ({
        ...area,
        pages: allowed(area.pages, access),
    })).filter(({ pages }) => pages.length > 0);

export const createLinksFor = (access: StaffAccess) => allowed(CREATE, access);

/** The page an address belongs to: editing a class is still Manage Classes. */
export function currentPage(
    areas: ReadonlyArray<NavArea>,
    url: string
): NavPage | undefined {
    const address = url.split(/[?#]/)[0];
    return areas
        .flatMap(({ pages }) => pages)
        .filter(
            ({ path }) =>
                path &&
                (address === path ||
                    // Every staff address starts with the dashboard's.
                    (path !== '/admin' && address.startsWith(`${path}/`)))
        )
        .sort((a, b) => (b.path?.length ?? 0) - (a.path?.length ?? 0))[0];
}

/** Names that start with the words come first, then names, then areas. */
export function searchPages(
    areas: ReadonlyArray<NavArea>,
    words: string
): Array<{ page: NavPage; area: string }> {
    const query = words.trim().toLowerCase();
    if (!query) return [];
    const rank = (page: string, area: string) =>
        [
            page.toLowerCase().startsWith(query),
            page.toLowerCase().includes(query),
            area.toLowerCase().includes(query),
        ].indexOf(true);
    return areas
        .flatMap(({ label, pages }) =>
            pages.map((page) => ({
                page,
                area: label,
                rank: rank(page.label, label),
            }))
        )
        .filter((result) => result.rank >= 0)
        .sort((a, b) => a.rank - b.rank)
        .map(({ page, area }) => ({ page, area }));
}
