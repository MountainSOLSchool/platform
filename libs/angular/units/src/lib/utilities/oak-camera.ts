import type { Box } from '../drawing/oak-drawing';

/** What the view is centered on, and how close it is. */
export interface Shot {
    x: number;
    y: number;
    zoom: number;
}

export interface ViewSize {
    width: number;
    height: number;
}

const limit = (value: number, low: number, high: number) =>
    Math.max(low, Math.min(high, value));

/** Starts and ends gently. */
export const ease = (t: number): number => {
    const u = limit(t, 0, 1);
    return u * u * (3 - 2 * u);
};

/** Keeps the view from sinking far below the ground. */
const aboveGround = (shot: Shot, view: ViewSize, ground: number): Shot => ({
    ...shot,
    y: Math.min(shot.y, ground + 170 - view.height / 2 / shot.zoom),
});

/** Fits a box in the view. `spare` leaves room for name tags above and below. */
export function shotOf(
    [left, top, right, bottom]: Box,
    view: ViewSize,
    {
        ground,
        maxZoom,
        spare,
    }: { ground: number; maxZoom: number; spare: number }
): Shot {
    return aboveGround(
        {
            x: (left + right) / 2,
            y: (top + bottom) / 2,
            zoom: Math.min(
                view.width / (right - left),
                Math.max(1, view.height - spare) / (bottom - top),
                maxZoom
            ),
        },
        view,
        ground
    );
}

/** Part way between two shots. A long way steps back to show the oak on the way. */
export function between(
    from: Shot,
    to: Shot,
    t: number,
    view: ViewSize,
    ground: number
): Shot {
    const distance =
        Math.hypot(to.x - from.x, to.y - from.y) * Math.min(from.zoom, to.zoom);
    const far = limit((distance - view.width * 0.55) / view.width, 0, 1);
    const zoom = Math.exp(
        Math.log(from.zoom) * (1 - t) + Math.log(to.zoom) * t
    );
    return aboveGround(
        {
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t,
            zoom: zoom * (1 - 0.55 * far * Math.sin(Math.PI * t) ** 2),
        },
        view,
        ground
    );
}

/**
 * Which two stops the reader is between, from where each one is on screen.
 * Side by side, the view follows the middle of the words. Stacked, it waits
 * for the next heading, so it stays still while a stop is read.
 */
export function whereReading(
    stops: ReadonlyArray<{ top: number; height: number }>,
    { start, end, stacked }: { start: number; end: number; stacked: boolean }
): { from: number; to: number; t: number } {
    const last = stops.length - 1;
    const room = end - start;
    const line = stacked ? start + room * 0.1 : start + room / 2;
    const mark = ({ top, height }: { top: number; height: number }) =>
        stacked ? top : top + height / 2;

    let from = 0;
    while (from < last && mark(stops[from + 1]) <= line) from++;
    if (from === last) return { from, to: from, t: 0 };

    const to = from + 1;
    const gap = mark(stops[to]) - line;
    return {
        from,
        to,
        t: stacked
            ? 1 - gap / (room * 0.85)
            : (1 - gap / (mark(stops[to]) - mark(stops[from])) - 0.12) / 0.76,
    };
}
