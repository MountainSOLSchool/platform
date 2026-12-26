/** left, top, right, bottom */
export type Box = [number, number, number, number];

export interface OakPath {
    name: string;
    groups: Array<{ name: string; units: Array<string> }>;
    choices: Array<string>;
}

type PathAndUnit = [path: string, unitId: string];

export const oakplan: {
    /** Fits the drawing to today's units. Call it before drawing anything. */
    plan(paths: Array<OakPath>): void;
};

export const onetree: {
    /** Where the ground is, for a grown oak and for a young one. */
    GROUND: number;
    YG: number;
    /** The paths that have a limb. */
    LIMB: Record<string, unknown>;
    /** A grown oak: the trunk and a limb for each of `paths`. */
    draw(
        hue: (path: string, unitId: string) => string,
        options: {
            paths: Array<string>;
            size: (path: string, unitId: string) => number;
        }
    ): string;
    /** A young oak: Ranger, and a shoot for each unit learned early. */
    child(
        state: (path: string, unitId: string) => { hue: string; size: number },
        options: { started: Array<PathAndUnit> }
    ): string;
    boxes(): Record<
        string,
        { box: Box; groups: Record<string, Box>; picks: Record<string, Box> }
    >;
    shootBoxes(started: Array<PathAndUnit>): Array<Box>;
};

export const oakscene: {
    /** Each path's groups, from the trunk outward. */
    build(): {
        order: Record<string, { groups: Array<string> }>;
        /** `tag` says where its name goes: over, under, or under and low. */
        stops: Array<{ id: string; tag?: string }>;
    };
    /** The pale shade behind a learned unit's symbol. */
    tint(path: string, unitId: string): string;
};

export const symbols: {
    /** A unit's symbol, as an SVG path 24 wide. */
    path(unitId: string): string;
};
