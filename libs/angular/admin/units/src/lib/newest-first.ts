/** IDs look like `fall2026`. Any others go last. */
export function newestFirst(a: string, b: string): number {
    const order = (id: string) => {
        const [, season, year] =
            /^(winter|spring|summer|fall)(\d{4})$/i.exec(id) ?? [];
        return season
            ? Number(year) * 4 +
                  ['winter', 'spring', 'summer', 'fall'].indexOf(
                      season.toLowerCase()
                  )
            : 0;
    };
    return order(b) - order(a);
}
