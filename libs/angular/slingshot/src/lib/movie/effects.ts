import { effectKindOf, firstPlaces } from '../content/effects';
import type { Place, Project, Scene, SceneEffect } from '../model';

type Context = CanvasRenderingContext2D;

/** Everything here is drawn as if the video were this large. */
const WIDTH = 540;
const HEIGHT = 960;
const INK = '#102a3a';
const SUN = '#F6C445';
const TURN = Math.PI * 2;
/** How long lines of a doodle stay the same, like the pages of a flip book. */
const PAGE = 1 / 8;
/** Without times for each word, the jaw moves this often in a second. */
const CHATTER = 3.4;

export const within = (value: number, least = 0, most = 1) =>
    Math.min(most, Math.max(least, value));
/** How far along it is between two moments, from 0 to 1. */
export const part = (t: number, from: number, to: number) =>
    within((t - from) / (to - from));
export const mix = (from: number, to: number, share: number) =>
    from + (to - from) * share;
export const slowDown = (share: number) => 1 - (1 - share) ** 3;
export const speedUp = (share: number) => share ** 3;
/** Goes a little too far, then settles. */
const overshoot = (share: number) =>
    share <= 0 ? 0 : 1 + 2.7 * (share - 1) ** 3 + 1.7 * (share - 1) ** 2;
/** Looks random and is the same every time. */
export function scatter(n: number): number {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
}

export interface Stage {
    context: Context;
    effect: SceneEffect;
    /** Seconds since the scene began. */
    t: number;
    seconds: number;
    /** Draws the scene's own picture over the whole frame. */
    picture: () => void;
    /** Captions are in the lower half, so words belong at the top. */
    isTopFree: boolean;
    /** From 0, closed, to 1. */
    jaw: number;
}

/** The picture larger, around a place in it, without showing its edges. */
function closeUp(
    { context, picture }: Stage,
    zoom: number,
    { x, y }: Place
): void {
    context.save();
    context.translate(
        within(WIDTH / 2 - x * WIDTH * zoom, WIDTH * (1 - zoom), 0),
        within(HEIGHT / 2 - y * HEIGHT * zoom, HEIGHT * (1 - zoom), 0)
    );
    context.scale(zoom, zoom);
    picture();
    context.restore();
}

function words(
    context: Context,
    text: string,
    { x, y, size, color }: { x: number; y: number; size: number; color: string }
): void {
    context.font = `900 ${size}px Archivo, sans-serif`;
    const room = WIDTH - 60;
    const width = context.measureText(text).width;
    if (width > room) {
        context.font = `900 ${(size * room) / width}px Archivo, sans-serif`;
    }
    context.textBaseline = 'middle';
    context.fillStyle = color;
    context.fillText(text, x, y);
}

function circle(context: Context, x: number, y: number, radius: number): void {
    context.beginPath();
    context.arc(x, y, radius, 0, TURN);
}

function drawEye(
    context: Context,
    { x, y }: Place,
    radius: number,
    t: number,
    side: number
): void {
    // Gravity pulls it down, and every little while something shakes it.
    const since = t % 1.7;
    const swing = Math.sin(t * 9 + side * 2) * 1.1 * Math.exp(-since * 1.6);
    const angle = Math.PI / 2 + swing;
    const [px, py] = [
        x + Math.cos(angle) * radius * 0.42,
        y + Math.sin(angle) * radius * 0.42,
    ];
    context.fillStyle = '#0004';
    circle(context, x + radius * 0.1, y + radius * 0.16, radius * 1.04);
    context.fill();
    context.fillStyle = '#fff';
    circle(context, x, y, radius);
    context.fill();
    context.lineWidth = radius * 0.1;
    context.strokeStyle = '#111';
    context.stroke();
    context.fillStyle = '#111';
    circle(context, px, py, radius * 0.5);
    context.fill();
    context.fillStyle = '#fff';
    circle(context, px - radius * 0.15, py - radius * 0.18, radius * 0.12);
    context.fill();
}

/** Two places in pixels, and how far apart they are. */
function eyesOf({ effect: { points } }: Stage) {
    const [left, right] = points.map(({ x, y }) => ({
        x: x * WIDTH,
        y: y * HEIGHT,
    }));
    const apart = Math.max(40, Math.hypot(right.x - left.x, right.y - left.y));
    return { left, right, apart };
}

function googlyEyes(stage: Stage): void {
    const { context, effect, t, picture } = stage;
    const { left, right, apart } = eyesOf(stage);
    picture();
    [left, right].forEach((eye, k) => {
        const size = overshoot(part(t, 0.5 + k * 0.25, 0.72 + k * 0.25));
        if (size > 0) {
            drawEye(context, eye, apart * 0.36 * effect.size * size, t, k);
        }
    });
}

function doodle(
    context: Context,
    t: number,
    color: string,
    line: [x: number, y: number][]
): void {
    const page = Math.floor(t / PAGE);
    context.strokeStyle = color;
    context.lineWidth = 9;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    line.forEach(([x, y], k) => {
        const wobbleX = (scatter(k + page * 7) - 0.5) * 9;
        const wobbleY = (scatter(k + page * 13 + 50) - 0.5) * 9;
        context.lineTo(x + wobbleX, y + wobbleY);
    });
    context.stroke();
}

function doodleFace(stage: Stage): void {
    const { context, t, picture } = stage;
    const { left, right, apart } = eyesOf(stage);
    picture();
    const middle = (left.x + right.x) / 2;
    const y = (left.y + right.y) / 2;
    const steps = (count: number) =>
        Array.from({ length: count + 1 }, (_, k) => k / count);
    if (t > 0.4) {
        for (const eye of [left, right]) {
            doodle(
                context,
                t,
                '#fff',
                steps(13).map((share) => [
                    eye.x + Math.cos(share * TURN) * apart * 0.28,
                    eye.y + Math.sin(share * TURN) * apart * 0.28,
                ])
            );
            context.fillStyle = '#fff';
            circle(context, eye.x, eye.y, apart * 0.1);
            context.fill();
        }
    }
    if (t > 0.8) {
        doodle(
            context,
            t,
            '#fff',
            steps(8).map((share) => [
                middle + (share - 0.5) * apart * 1.3,
                y + apart * (0.75 + Math.sin(share * Math.PI) * 0.4),
            ])
        );
    }
    if (t > 1.2) {
        const side = middle > WIDTH / 2 ? -1 : 1;
        const wave = t < 4 ? Math.sin(t * 13) * apart * 0.2 : 0;
        const hand: [number, number] = [
            middle + side * apart * 1.7,
            y + apart * 0.1 + wave,
        ];
        doodle(context, t, SUN, [
            [middle + side * apart * 0.95, y + apart * 1.15],
            [middle + side * apart * 1.45, y + apart * 0.9],
            hand,
        ]);
        for (const finger of [-0.25, 0.05, 0.35]) {
            doodle(context, t, SUN, [
                hand,
                [hand[0] + side * apart * finger, hand[1] - apart * 0.35],
            ]);
        }
    }
}

function talkingMouth(stage: Stage): void {
    const { context, effect, picture, jaw } = stage;
    picture();
    const half = 62 * effect.size;
    const high = half * 0.8;
    const open = jaw * half * 0.75;
    if (open < 1) {
        return;
    }
    const x = effect.points[0].x * WIDTH;
    const y = effect.points[0].y * HEIGHT;
    context.fillStyle = '#3a0c16';
    context.fillRect(x - half, y, half * 2, open + high * 0.4);
    context.save();
    context.translate(0, open);
    context.beginPath();
    context.moveTo(x - half, y);
    context.lineTo(x + half, y);
    context.lineTo(x + half, y + high * 0.4);
    context.quadraticCurveTo(x + half * 0.8, y + high, x, y + high);
    context.quadraticCurveTo(
        x - half * 0.8,
        y + high,
        x - half,
        y + high * 0.4
    );
    context.closePath();
    context.clip();
    picture();
    context.restore();
}

function dunDunDun(stage: Stage): void {
    const { context, effect, t } = stage;
    const zooms = [1, 1.45, 2.05, 2.9];
    const starts = [0, 0.6, 1.1, 1.6];
    const step = starts.filter((start) => t >= start).length - 1;
    const back = slowDown(part(t, 2.8, 3.3));
    const shake = step ? Math.exp(-(t - starts[step]) * 14) * 0.015 : 0;
    const { x, y } = effect.points[0];
    closeUp(stage, mix(zooms[Math.max(0, step)], 1, back), {
        x: x + Math.sin(t * 70) * shake,
        y: y + Math.cos(t * 60) * shake,
    });
    if (step > 0 && back < 1) {
        const edge = context.createRadialGradient(
            WIDTH / 2,
            HEIGHT / 2,
            150,
            WIDTH / 2,
            HEIGHT / 2,
            620
        );
        edge.addColorStop(0, 'rgba(110, 10, 10, 0)');
        edge.addColorStop(1, `rgba(110, 10, 10, ${0.25 * step * (1 - back)})`);
        context.fillStyle = edge;
        context.fillRect(0, 0, WIDTH, HEIGHT);
    }
}

function meetTheStar(stage: Stage): void {
    const { context, effect, t, seconds, isTopFree } = stage;
    const leaves = Math.min(4, seconds - 0.3);
    const share =
        slowDown(part(t, 0.6, 0.85)) *
        (1 - speedUp(part(t, leaves, leaves + 0.25)));
    closeUp(stage, mix(1, 1.6, share), effect.points[0]);
    if (share <= 0) {
        return;
    }
    context.fillStyle = `rgba(246, 196, 69, ${0.5 * share})`;
    context.globalCompositeOperation = 'multiply';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.globalCompositeOperation = 'source-over';
    const y = isTopFree ? 80 : 640;
    context.save();
    context.translate(mix(-WIDTH, 0, share), y);
    context.fillStyle = INK;
    context.beginPath();
    context.moveTo(0, 40);
    context.lineTo(WIDTH, 0);
    context.lineTo(WIDTH, 170);
    context.lineTo(0, 210);
    context.fill();
    context.rotate(-0.074);
    context.textAlign = 'left';
    words(context, wordsOf(effect), { x: 24, y: 126, size: 104, color: SUN });
    context.restore();
}

function waitWhat(stage: Stage): void {
    const { context, effect, t, seconds, picture, isTopFree } = stage;
    picture();
    const ends = Math.min(3.4, seconds - 0.2);
    if (t < 0.8 || t > ends) {
        return;
    }
    // Takes the color out. `filter` would be simpler, but iPhones lack it.
    context.globalCompositeOperation = 'saturation';
    context.fillStyle = '#808080';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.globalCompositeOperation = 'source-over';
    const size = overshoot(part(t, 1, 1.25));
    if (size <= 0) {
        return;
    }
    context.save();
    context.translate(WIDTH / 2, isTopFree ? 180 : 780);
    context.rotate(-0.05);
    context.scale(size, size);
    context.textAlign = 'center';
    context.fillStyle = SUN;
    context.fillRect(-WIDTH, -62, WIDTH * 2, 124);
    words(context, wordsOf(effect), { x: 0, y: 6, size: 88, color: INK });
    context.restore();
}

function lookCloser(stage: Stage): void {
    const { context, effect, t, seconds, picture } = stage;
    const leaves = Math.min(5, seconds - 0.3);
    const shade = part(t, 0, 0.25) * (1 - part(t, leaves, leaves + 0.25));
    picture();
    if (shade <= 0) {
        return;
    }
    context.fillStyle = `rgba(0, 0, 0, ${0.6 * shade})`;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const found = slowDown(part(t, 1.7, 2.2));
    const grows = slowDown(part(t, 2.1, 2.5));
    const back = part(t, 1, 1.6);
    const at = effect.points[0];
    const x =
        mix(mix(mix(0.2, 0.8, part(t, 0.2, 1)), 0.25, back), at.x, found) *
        WIDTH;
    const y =
        mix(mix(0.22 + 0.08 * Math.sin(t * 4), 0.75, back), at.y, found) *
        HEIGHT;
    const radius = mix(95, 200, grows);
    const zoom = mix(1.5, 2.6, grows);
    context.save();
    context.globalAlpha = shade;
    context.save();
    circle(context, x, y, radius);
    context.clip();
    context.translate(x * (1 - zoom), y * (1 - zoom));
    context.scale(zoom, zoom);
    picture();
    context.restore();
    context.strokeStyle = SUN;
    context.lineWidth = 16;
    circle(context, x, y, radius);
    context.stroke();
    // Its handle points away from the nearest side.
    const side = x > WIDTH * 0.6 ? -1 : 1;
    const edge = radius * 0.76;
    context.lineWidth = 28;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x + side * edge, y + edge);
    context.lineTo(x + side * (edge + 90), y + edge + 90);
    context.stroke();
    context.restore();
}

function boogie({ context, t, seconds, picture }: Stage): void {
    const ends = Math.min(4, seconds);
    const strength = part(t, 0.35, 0.5) * (1 - part(t, ends - 0.4, ends));
    const beat = ((t - 0.4) / 0.6) * TURN;
    const squash = Math.sin(beat) * 0.12 * strength;
    context.save();
    context.translate(WIDTH / 2, HEIGHT + 18 * strength);
    context.rotate(Math.sin(beat / 2) * 0.025 * strength);
    // Large enough that its edges never come into the frame.
    const least = 1 + 0.24 * strength;
    context.scale(least - squash, least + squash);
    context.translate(-WIDTH / 2, -HEIGHT);
    picture();
    context.restore();
}

const DRAWN: Record<SceneEffect['id'], (stage: Stage) => void> = {
    eyes: googlyEyes,
    talk: talkingMouth,
    face: doodleFace,
    zoom: dunDunDun,
    star: meetTheStar,
    wait: waitWhat,
    find: lookCloser,
    dance: boogie,
};

export function wordsOf({ id, text }: SceneEffect): string {
    return text?.trim() || (effectKindOf(id)?.text?.otherwise ?? '');
}

/** How far the mouth is open. It follows the voice as closely as it can. */
export function jawAt(scene: Scene, t: number): number {
    const { voice, clip, live, seconds } = scene;
    const isLive = live && clip?.kind === 'video';
    const spoken = isLive ? clip.spoken : voice?.spoken;
    if (spoken && spoken.text === scene.say) {
        // The times of a clip count from its beginning, not from its used part.
        const moment = isLive ? t + clip.start : t;
        const all = spoken.text.split(/\s+/).filter(Boolean);
        const k = spoken.times.findIndex(
            ([start, end]) => moment >= start && moment < end
        );
        if (k < 0) {
            return 0;
        }
        const [start, end] = spoken.times[k];
        const beats = Math.max(1, Math.round((all[k]?.length ?? 1) / 4));
        const share = (moment - start) / Math.max(0.05, end - start);
        return Math.abs(Math.sin(share * beats * Math.PI));
    }
    const until = isLive
        ? seconds
        : Math.min(seconds, voice?.duration ?? Math.min(seconds, 3));
    if (t < 0.15 || t > until - 0.1) {
        return 0;
    }
    return Math.abs(Math.sin(t * CHATTER * Math.PI + Math.sin(t * 3)));
}

/** Draws a scene's picture with its effect. `picture` fills the canvas. */
export function drawEffect(
    context: Context,
    project: Project,
    scene: Scene,
    t: number,
    picture: () => void
): void {
    const { effect } = scene;
    if (!effect || !DRAWN[effect.id]) {
        picture();
        return;
    }
    const { width, height } = context.canvas;
    const points = firstPlaces(effect.id).map(
        (place, k) => effect.points[k] ?? place
    );
    context.save();
    context.scale(width / WIDTH, height / HEIGHT);
    DRAWN[effect.id]({
        context,
        effect: { ...effect, points },
        t,
        seconds: scene.seconds,
        picture: () => {
            context.save();
            context.scale(WIDTH / width, HEIGHT / height);
            picture();
            context.restore();
        },
        isTopFree: !project.captions || (project.captionStyle?.y ?? 1) > 0.5,
        jaw: effect.id === 'talk' ? jawAt(scene, t) : 0,
    });
    context.restore();
}
