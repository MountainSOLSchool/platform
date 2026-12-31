import { cutKindOf } from '../content/effects';
import type { CutId, Project } from '../model';
import { mix, part, scatter, slowDown, speedUp, within } from './effects';

const WIDTH = 540;
const HEIGHT = 960;
const DARK = '#0b0f0c';
const TURN = Math.PI * 2;
const STRIPS = 6;

interface Change {
    context: CanvasRenderingContext2D;
    /** From 0, when the next scene begins, to 1. */
    share: number;
    /** The last picture of the scene before, over the whole frame. */
    before: () => void;
    after: () => void;
}

/** How a scene gives way to the next one, if it doesn't just stop. */
export function cutInto(project: Project, index: number) {
    return index > 0 ? cutKindOf(project.scenes[index - 1]?.cut) : undefined;
}

export function isCutting(
    project: Project,
    index: number,
    localTime: number
): boolean {
    const cut = cutInto(project, index);
    return !!cut && localTime < cut.seconds;
}

function moved(
    context: CanvasRenderingContext2D,
    move: () => void,
    draw: () => void
): void {
    context.save();
    move();
    draw();
    context.restore();
}

/** Several copies on top of each other look like one that moves fast. */
function blurred(
    context: CanvasRenderingContext2D,
    copies: number,
    draw: (copy: number) => void
): void {
    for (let copy = 0; copy < copies; copy++) {
        context.globalAlpha = 1 / (copy + 1);
        draw(copy);
    }
    context.globalAlpha = 1;
}

function whip({ context, share, before, after }: Change): void {
    const way =
        share < 0.5 ? speedUp(share * 2) / 2 : 1 - speedUp((1 - share) * 2) / 2;
    const speed = Math.sin(share * Math.PI);
    blurred(context, speed > 0.05 ? 8 : 1, (copy) => {
        const x = -way * WIDTH + (speed > 0.05 ? (copy - 3.5) * speed * 20 : 0);
        moved(context, () => context.translate(x, 0), before);
        moved(context, () => context.translate(x + WIDTH, 0), after);
        // What a copy leaves open at a side is filled with the same picture.
        if (x > 0) {
            moved(context, () => context.translate(x - WIDTH, 0), before);
        }
        if (x < -WIDTH) {
            moved(context, () => context.translate(x + 2 * WIDTH, 0), after);
        }
    });
}

function around(context: CanvasRenderingContext2D, zoom: number, turn = 0) {
    context.translate(WIDTH / 2, HEIGHT / 2);
    context.rotate(turn);
    context.scale(zoom, zoom);
    context.translate(-WIDTH / 2, -HEIGHT / 2);
}

function thru({ context, share, before, after }: Change): void {
    moved(
        context,
        () => around(context, mix(1, 8, speedUp(part(share, 0, 0.75)))),
        before
    );
    const comes = part(share, 0.45, 1);
    if (comes > 0) {
        context.globalAlpha = within(comes * 2.2);
        const zoom = mix(0.3, 1, slowDown(comes));
        moved(context, () => around(context, zoom), after);
        context.globalAlpha = 1;
    }
}

function spin({ context, share, before, after }: Change): void {
    const way = share < 0.5 ? 4 * share ** 3 : 1 - 4 * (1 - share) ** 3;
    const speed = Math.sin(share * Math.PI);
    blurred(context, speed > 0.1 ? 6 : 1, (copy) =>
        moved(
            context,
            () =>
                around(
                    context,
                    1 + speed * 1.15,
                    way * TURN + copy * speed * 0.05
                ),
            share < 0.5 ? before : after
        )
    );
}

function blink({ context, share, before, after }: Change): void {
    const isClosing = share < 0.5;
    (isClosing ? before : after)();
    const shut = isClosing
        ? speedUp(part(share, 0, 0.42))
        : 1 - slowDown(part(share, 0.58, 1));
    if (shut <= 0) {
        return;
    }
    const edge = mix(-20, HEIGHT / 2 + 4, shut);
    const bend = (1 - shut) * 170;
    context.fillStyle = DARK;
    for (const lid of ['top', 'bottom']) {
        const from = (y: number) => (lid === 'top' ? y : HEIGHT - y);
        context.beginPath();
        context.moveTo(0, from(-5));
        context.lineTo(0, from(edge + bend));
        context.quadraticCurveTo(
            WIDTH / 2,
            from(edge - bend),
            WIDTH,
            from(edge + bend)
        );
        context.lineTo(WIDTH, from(-5));
        context.fill();
    }
}

function iris({ context, share, before, after }: Change): void {
    const isClosing = share < 0.58;
    const largest = 640;
    const radius = isClosing
        ? share < 0.5
            ? mix(largest, 110, slowDown(part(share, 0, 0.36)))
            : mix(110, 0, part(share, 0.5, 0.57))
        : mix(0, largest, speedUp(part(share, 0.6, 1)));
    context.fillStyle = DARK;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    if (radius < 1) {
        return;
    }
    context.save();
    context.beginPath();
    context.arc(WIDTH / 2, HEIGHT / 2, radius, 0, TURN);
    context.clip();
    (isClosing ? before : after)();
    context.restore();
}

function rip({ context, share, before, after }: Change): void {
    after();
    const tears = part(share, 0, 0.3);
    const parts = speedUp(part(share, 0.25, 1));
    const teeth = Array.from({ length: 19 }, (_, k) => ({
        x: (k / 18) * WIDTH,
        y: HEIGHT / 2 + (scatter(k + 3) - 0.5) * 60,
    }));
    for (const side of [-1, 1]) {
        const outline = (more: number) => {
            const far = side > 0 ? HEIGHT + 60 : -60;
            context.beginPath();
            teeth.forEach(({ x, y }) => context.lineTo(x, y - side * more));
            context.lineTo(WIDTH, far);
            context.lineTo(0, far);
            context.closePath();
        };
        context.save();
        context.translate(0, side * (parts * HEIGHT * 0.66 + tears * 7));
        context.rotate(side * parts * 0.12);
        if (tears > 0) {
            // The torn edge of the paper.
            outline(11);
            context.fillStyle = '#fff';
            context.fill();
        }
        outline(tears > 0 ? -2 : 1);
        context.clip();
        before();
        context.restore();
    }
}

function drop({ context, share, before, after }: Change): void {
    after();
    const t = share * 1.3;
    const swing = 0.28 * (1 - Math.exp(-t * 4) * Math.cos(t * 11));
    const fall = speedUp(part(t, 0.8, 1.2)) * HEIGHT * 1.7;
    if (fall >= HEIGHT * 1.7) {
        return;
    }
    context.save();
    context.translate(0, fall);
    context.rotate(swing);
    context.fillStyle = '#0005';
    context.fillRect(10, 12, WIDTH, HEIGHT);
    before();
    context.restore();
}

function strips({ context, share, before, after }: Change): void {
    after();
    const width = WIDTH / STRIPS;
    for (let k = 0; k < STRIPS; k++) {
        const late = k * 0.09;
        const y = speedUp(part(share, late, late + 0.55)) * (HEIGHT + 20);
        if (y >= HEIGHT) {
            continue;
        }
        context.save();
        context.beginPath();
        context.rect(k * width - 0.5, y, width + 1, HEIGHT);
        context.clip();
        context.translate(0, y);
        before();
        context.restore();
    }
}

const DRAWN: Record<CutId, (change: Change) => void> = {
    whip,
    thru,
    spin,
    blink,
    iris,
    rip,
    drop,
    strips,
};

/** `before` and `after` each fill the canvas with a picture. */
export function drawCut(
    context: CanvasRenderingContext2D,
    id: CutId,
    share: number,
    before: () => void,
    after: () => void
): void {
    const { width, height } = context.canvas;
    const full = (draw: () => void) => () => {
        context.save();
        context.scale(WIDTH / width, HEIGHT / height);
        draw();
        context.restore();
    };
    context.save();
    context.scale(width / WIDTH, height / HEIGHT);
    DRAWN[id]({ context, share, before: full(before), after: full(after) });
    context.restore();
}
