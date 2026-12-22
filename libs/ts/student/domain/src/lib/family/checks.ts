/** Where the problem is, like `guardians.0.phone`, and what to do about it. */
export interface FamilyProblem {
    field: string;
    message: string;
}

export type Fields = Record<string, unknown>;

const LONGEST = 200;
const LONGEST_NOTE = 2000;
const MOST_ITEMS = 10;

export const asFields = (value: unknown): Fields =>
    value && typeof value === 'object' ? (value as Fields) : {};

/** Reads known fields out of a request, collecting what's wrong with them. */
export class Checks {
    readonly problems: Array<FamilyProblem> = [];

    text(
        fields: Fields,
        key: string,
        path: string,
        { isRequired = true, longest = LONGEST } = {}
    ): string {
        const value = fields[key];
        const trimmed = typeof value === 'string' ? value.trim() : '';
        if (!trimmed && isRequired) {
            this.add(`${path}.${key}`, 'Enter this to continue');
        } else if (trimmed.length > longest) {
            this.add(`${path}.${key}`, `Use ${longest} characters or fewer`);
        }
        return trimmed;
    }

    note(fields: Fields, key: string, path: string): string {
        return this.text(fields, key, path, {
            isRequired: false,
            longest: LONGEST_NOTE,
        });
    }

    phone(
        fields: Fields,
        key: string,
        path: string,
        { isRequired = true } = {}
    ): string {
        const value = this.text(fields, key, path, { isRequired });
        const count = value.replace(/\D/g, '').length;
        if (value && (count < 10 || count > 15)) {
            this.add(
                `${path}.${key}`,
                'Enter a phone number with its area code'
            );
        }
        return value;
    }

    email(
        fields: Fields,
        key: string,
        path: string,
        { isRequired = true } = {}
    ): string {
        const value = this.text(fields, key, path, { isRequired });
        if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            this.add(`${path}.${key}`, 'Enter an email like name@example.com');
        }
        return value;
    }

    yesOrNo(fields: Fields, key: string, path: string): boolean {
        const value = fields[key];
        if (typeof value !== 'boolean') {
            this.add(`${path}.${key}`, 'Choose one');
        }
        return value === true;
    }

    oneOf<T extends string>(
        fields: Fields,
        key: string,
        path: string,
        options: ReadonlyArray<T>
    ): T {
        const value = options.find((option) => option === fields[key]);
        if (!value) this.add(`${path}.${key}`, 'Choose one');
        return value ?? options[0];
    }

    /** Typed as text on the page, stored as a number. */
    number(
        fields: Fields,
        key: string,
        path: string,
        [least, most]: [number, number]
    ): number {
        const typed = String(fields[key] ?? '').trim();
        const value = Number(typed);
        if (!typed) {
            this.add(`${path}.${key}`, 'Enter this to continue');
        } else if (!(value >= least && value <= most)) {
            this.add(
                `${path}.${key}`,
                `Enter a number from ${least} to ${most}`
            );
        }
        return value;
    }

    /** A calendar day typed as year-month-day, returned like 2016-06-15. */
    pastDay(fields: Fields, key: string, path: string): string {
        const typed = this.text(fields, key, path, { isRequired: false });
        const [year = '', month = '', day = ''] = typed.split('-');
        const field = `${path}.${key}`;
        if (!year || !month || !day) {
            this.add(field, 'Enter the month, day and year');
            return '';
        }
        const date = new Date(
            Date.UTC(Number(year), Number(month) - 1, Number(day))
        );
        const isRealDay =
            /^\d{4}-\d{1,2}-\d{1,2}$/.test(typed) &&
            date.getUTCMonth() === Number(month) - 1 &&
            date.getUTCDate() === Number(day);
        if (!isRealDay) {
            this.add(field, 'Enter a real date, like 6 15 2016');
            return '';
        }
        if (date.getTime() > Date.now() || Number(year) < 1920) {
            this.add(field, 'Check the year');
        }
        return date.toISOString().slice(0, 10);
    }

    list<T>(
        value: unknown,
        path: string,
        fewest: number,
        read: (fields: Fields, path: string) => T,
        noun: [one: string, many: string] = ['person', 'people']
    ): Array<T> {
        const list = Array.isArray(value) ? value : [];
        if (list.length < fewest) {
            this.add(
                path,
                `Add at least ${fewest === 1 ? `one ${noun[0]}` : `${fewest} ${noun[1]}`}`
            );
        }
        if (list.length > MOST_ITEMS) {
            this.add(path, `Add ${MOST_ITEMS} ${noun[1]} or fewer`);
            return [];
        }
        return list.map((item, index) =>
            read(asFields(item), `${path}.${index}`)
        );
    }

    private add(field: string, message: string): void {
        this.problems.push({ field, message });
    }
}
