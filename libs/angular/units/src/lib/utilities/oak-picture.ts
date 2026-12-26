import {
    type Box,
    type OakPath,
    oakplan,
    oakscene,
    onetree,
    symbols,
} from '../drawing/oak-drawing';
import { choiceTitle } from './curriculum';
import { type OakUnit, stopId, type StudentOak } from './student-oak';

export interface OakPicture {
    /** False when none of the student's paths can be drawn: a bare trunk looks like a dead tree. */
    isWorthShowing: boolean;
    svg: string;
    box: Box;
    /** How far down the ground is. */
    ground: number;
    /** What to look at for each stop. */
    views: Record<string, Box>;
    /** Where to tap for each stop. */
    targets: Record<string, Box>;
    /** Where each stop's name tag goes: over, under, or under and low. */
    tags: Record<string, string>;
}

const YOUNG: Box = [-60, -660, 1180, 920];

const pad = ([left, top, right, bottom]: Box, by: number): Box => [
    left - by,
    top - by,
    right + by,
    bottom + by,
];

const around = (boxes: Array<Box>): Box => [
    Math.min(...boxes.map(([left]) => left)),
    Math.min(...boxes.map(([, top]) => top)),
    Math.max(...boxes.map(([, , right]) => right)),
    Math.max(...boxes.map(([, , , bottom]) => bottom)),
];

/** Grows the drawing's boughs to match today's units. Returns their groups in order. */
export function planOak(paths: Array<OakPath>) {
    oakplan.plan(paths);
    return oakscene.build().order;
}

/** Draws a student's oak. Call `planOak` first. */
export function drawStudentOak(oak: StudentOak): OakPicture {
    const states = new Map(
        oak.stops.flatMap(({ units }) =>
            units.map(({ id, state }) => [id, state] as const)
        )
    );
    // Learned leaves are full size and wear the path's color; the rest wait, small and green.
    const leaf = (path: string, unitId: string) => {
        const state = states.get(unitId);
        if (state === 'learned') return { hue: path, size: 1 };
        return state === 'open'
            ? { hue: 'ready', size: 0.72 }
            : { hue: 'rest', size: 0.6 };
    };

    const paths = oak.paths.filter((path) => onetree.LIMB[path]);
    const boxes = onetree.boxes();
    const views: Record<string, Box> = {};
    const targets: Record<string, Box> = {};
    const places = new Map(
        oakscene.build().stops.map(({ id, tag }) => [id, tag ?? 'over'])
    );
    const tags = Object.fromEntries(
        oak.stops.map(({ id }) => [
            id,
            places.get(id.replaceAll('/', '-')) ?? 'over',
        ])
    );
    const add = (id: string, box: Box, space: number) => {
        targets[id] = box;
        views[id] = pad(box, space);
    };

    paths.forEach((path) => {
        const { box, groups, picks } = boxes[path];
        if (!oak.isYoung) add(stopId(path), box, 64);
        Object.entries(groups).forEach(([group, box]) =>
            add(stopId(path, group), box, 70)
        );
        oak.stops
            .filter(({ id }) => id.startsWith(`${stopId(path)}/`))
            .filter(({ id }) => id.endsWith('/choice'))
            .forEach(({ id, title }) => {
                const pick = Object.entries(picks).find(
                    ([name]) =>
                        choiceTitle(name).toLowerCase() === title.toLowerCase()
                );
                if (pick) add(id, pick[1], 120);
            });
    });

    const home = oak.stops[0].id;
    if (oak.isYoung) {
        const shoots = onetree.shootBoxes(oak.shoots);
        new Set(oak.shoots.map(([path]) => path)).forEach((path) =>
            add(
                stopId(path),
                around(shoots.filter((_, i) => oak.shoots[i][0] === path)),
                60
            )
        );
        views[home] = [60, -600, 1050, 860];
        return {
            isWorthShowing: true,
            svg: toSvg(onetree.child(leaf, { started: oak.shoots }), YOUNG),
            box: YOUNG,
            ground: onetree.YG,
            views,
            targets,
            tags,
        };
    }

    const trunk: Box = [350, 0, 780, onetree.GROUND + 60];
    const whole = around([trunk, ...paths.map((path) => boxes[path].box)]);
    views[home] = pad(whole, 60);
    const box = pad(whole, 130);
    return {
        isWorthShowing: paths.length > 0,
        svg: toSvg(
            onetree.draw((path, unitId) => leaf(path, unitId).hue, {
                paths,
                size: (path, unitId) => leaf(path, unitId).size,
            }),
            box
        ),
        box,
        ground: onetree.GROUND,
        views,
        targets,
        tags,
    };
}

const toSvg = (drawing: string, [left, top, right, bottom]: Box): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${right - left}" height="${bottom - top}" viewBox="${left} ${top} ${right - left} ${bottom - top}">${drawing}</svg>`;

export const symbolPath = (unitId: string): string => symbols.path(unitId);

/** The color behind a unit's symbol, matching its leaf. */
export function symbolTint(path: string | undefined, unit: OakUnit): string {
    if (unit.state === 'learned') {
        // A path that's new or renamed has no colors of its own yet.
        return path && onetree.LIMB[path]
            ? oakscene.tint(path, unit.id)
            : '#a9d6ae';
    }
    return unit.state === 'open' ? '#ffedb0' : '#e3efdf';
}
