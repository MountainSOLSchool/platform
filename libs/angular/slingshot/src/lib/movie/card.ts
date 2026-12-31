import { balanceLines } from './captions';

/** The drawing's own measures. It's scaled to the canvas. */
const WIDTH = 1080;
const HEIGHT = 1920;
const FONT = 'Archivo, sans-serif';
const SHORE = 860;
const CREDITS = { top: 1330, width: 860, height: 310 };
/** As parts of the letters' size. */
const LEADING = 1.3;
const GAP = 0.4;
const NEAR_WOODS = '#14290a';

interface Star {
    x: number;
    y: number;
    radius: number;
    color: string;
    brightness: number;
    appears: number;
}

interface Scenery {
    ridges: { path: Path2D; top: number; color: string }[];
    woods: Path2D;
    glints: Path2D;
    stars: Star[];
}

let scenery: Scenery | undefined;

/** The same numbers every time, so the player and the export match. */
function numbersFrom(seed: number): () => number {
    let last = seed;
    return () => (last = (last * 16807) % 2147483647) / 2147483647;
}

/** Long rounded mountains. `leaves` roughens the edge like treetops. */
function ridgePath(
    top: number,
    height: number,
    seed: number,
    leaves: number
): Path2D {
    const next = numbersFrom(seed);
    const [a, b, c] = [next() * 6, next() * 6, next() * 6];
    const path = new Path2D();
    path.moveTo(-10, HEIGHT);
    for (let x = -10; x <= WIDTH + 10; x += 9) {
        const mountain =
            0.6 * Math.sin(x / 260 + a) +
            0.3 * Math.sin(x / 118 + b) +
            0.1 * Math.sin(x / 47 + c);
        path.lineTo(x, top - height * mountain - leaves * next());
    }
    path.lineTo(WIDTH + 10, HEIGHT);
    path.closePath();
    return path;
}

function addSpruce(path: Path2D, x: number, foot: number, height: number) {
    const tiers = 6;
    path.moveTo(x, foot - height);
    for (const side of [1, -1]) {
        for (let k = 1; k <= tiers; k++) {
            const tier = side === 1 ? k : tiers + 1 - k;
            const y = foot - height + (height * tier) / tiers;
            const reach = height * (0.05 + 0.032 * tier);
            const tip = [x + side * reach, y] as const;
            const notch = [x + side * reach * 0.5, y - height * 0.035] as const;
            path.lineTo(...(side === 1 ? tip : notch));
            path.lineTo(...(side === 1 ? notch : tip));
        }
    }
    path.closePath();
}

/** Spruces at both sides of a dark bank, low in the middle. */
function woodsPath(): Path2D {
    const next = numbersFrom(91);
    const path = new Path2D();
    path.moveTo(0, HEIGHT);
    path.lineTo(0, 1690);
    path.quadraticCurveTo(WIDTH / 2, 1850, WIDTH, 1680);
    path.lineTo(WIDTH, HEIGHT);
    path.closePath();
    for (let k = 0; k < 9; k++) {
        const place = k * 46 - 14;
        const height = () => (330 - k * 25) * (0.72 + next() * 0.5);
        addSpruce(path, place + next() * 30, 1740 + k * 11, height());
        addSpruce(path, WIDTH - place - next() * 30, 1730 + k * 12, height());
    }
    return path;
}

function glintsPath(): Path2D {
    const next = numbersFrom(17);
    const path = new Path2D();
    // Only where there are no words: along the shore, and beside "School".
    for (let k = 0; k < 16; k++) {
        const width = 40 + next() * 160;
        const x = next() * WIDTH - width / 2;
        path.rect(x, SHORE + 12 + next() * 52, width, 2.5);
    }
    for (let k = 0; k < 18; k++) {
        const width = 40 + next() * 110;
        const outward = next() * 170 - width / 2;
        const x = k % 2 ? outward : WIDTH - outward - width;
        path.rect(x, 1150 + next() * 240, width, 3.5);
    }
    return path;
}

function scatterStars(): Star[] {
    const next = numbersFrom(7);
    return Array.from({ length: 90 }, () => {
        const y = next() * 640;
        return {
            x: next() * WIDTH,
            y,
            radius: 1.6 + next() ** 3 * 4.4,
            color: next() < 0.4 ? '#ffe58a' : '#fff',
            brightness: (1 - y / 700) * (0.55 + next() * 0.45),
            appears: next() * 0.7,
        };
    });
}

function makeScenery(): Scenery {
    return {
        ridges: [
            { top: 540, color: '#3f86a0', path: ridgePath(600, 60, 11, 0) },
            { top: 616, color: '#2a7478', path: ridgePath(668, 52, 29, 3) },
            { top: 694, color: '#1d6a48', path: ridgePath(738, 44, 37, 8) },
            { top: 776, color: '#124a26', path: ridgePath(806, 30, 52, 15) },
        ],
        woods: woodsPath(),
        glints: glintsPath(),
        stars: scatterStars(),
    };
}

/** From 0 to 1 between two moments, slowing down as it arrives. */
function arrive(seconds: number, from: number, to: number): number {
    const part = Math.min(1, Math.max(0, (seconds - from) / (to - from)));
    return 1 - (1 - part) ** 3;
}

function fade(
    context: CanvasRenderingContext2D,
    shape: 'down' | [x: number, y: number],
    [from, to]: [number, number],
    colors: [number, string][]
): CanvasGradient {
    const gradient =
        shape === 'down'
            ? context.createLinearGradient(0, from, 0, to)
            : context.createRadialGradient(...shape, from, ...shape, to);
    colors.forEach(([at, color]) => gradient.addColorStop(at, color));
    return gradient;
}

function drawSky(
    context: CanvasRenderingContext2D,
    { stars }: Scenery,
    seconds: number
): void {
    context.fillStyle = fade(
        context,
        'down',
        [0, 760],
        [
            [0, '#0a1730'],
            [0.45, '#123f5a'],
            [1, '#4d87a0'],
        ]
    );
    context.fillRect(0, 0, WIDTH, SHORE);
    const sun = 700 - 60 * arrive(seconds, 0, 1.2);
    context.fillStyle = fade(
        context,
        [330, sun],
        [0, 780],
        [
            [0, '#ffd866'],
            [0.28, 'rgba(249, 190, 74, 0.94)'],
            // Rose between the two: gold straight over blue turns muddy.
            [0.55, 'rgba(214, 122, 98, 0.62)'],
            [0.8, 'rgba(128, 88, 122, 0.28)'],
            [1, 'rgba(90, 80, 130, 0)'],
        ]
    );
    context.fillRect(0, 0, WIDTH, SHORE);
    for (const { x, y, radius, color, brightness, appears } of stars) {
        context.globalAlpha =
            brightness * arrive(seconds, appears - 0.2, appears + 0.4);
        context.fillStyle = color;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
    }
    context.globalAlpha = 1;
}

function drawLand(
    context: CanvasRenderingContext2D,
    { ridges, glints, woods }: Scenery,
    seconds: number
): void {
    const rise = 1 - arrive(seconds, 0, 1.2);
    ridges.forEach(({ path, top, color }, k) => {
        const lower = rise * (24 + 22 * k);
        context.translate(0, lower);
        // Paler toward the foot, like mist in the valleys.
        context.fillStyle = fade(
            context,
            'down',
            [top, top + 260],
            [
                [0.2, color],
                [1, '#5f9fae'],
            ]
        );
        context.fill(path);
        context.translate(0, -lower);
    });
    context.fillStyle = fade(
        context,
        'down',
        [SHORE, HEIGHT],
        [
            [0, '#2f7f9f'],
            [0.12, '#1f6891'],
            [0.6, '#123f5a'],
            [1, '#0b2a3f'],
        ]
    );
    context.fillRect(0, SHORE, WIDTH, HEIGHT - SHORE);
    context.fillStyle = fade(
        context,
        'down',
        [SHORE, 1500],
        [
            [0, 'rgba(255, 233, 138, 0.55)'],
            [1, 'rgba(255, 233, 138, 0.08)'],
        ]
    );
    context.fill(glints);
    context.translate(0, rise * 110);
    context.fillStyle = NEAR_WOODS;
    context.fill(woods);
    context.translate(0, -rise * 110);
}

function setText(
    context: CanvasRenderingContext2D,
    weight: number,
    size: number,
    color: string
): void {
    context.font = `${weight} ${size}px ${FONT}`;
    context.fillStyle = color;
}

/** As large as fits above what phone apps put over the lower part. */
function drawCredits(
    context: CanvasRenderingContext2D,
    credits: string[]
): void {
    let size = 38;
    let groups: string[][];
    let height: number;
    do {
        size -= 2;
        setText(context, 700, size, '#fff');
        groups = credits.map((credit) =>
            balanceLines(
                credit,
                CREDITS.width,
                (line) => context.measureText(line).width
            )
        );
        height = (groups.flat().length * LEADING + groups.length * GAP) * size;
    } while (height > CREDITS.height && size > 24);
    let y = CREDITS.top;
    for (const lines of groups) {
        for (const line of lines) {
            context.fillText(line, WIDTH / 2, y);
            y += size * LEADING;
        }
        y += size * GAP;
    }
}

/** The end of every video. It settles within 1.2 seconds, and then holds. */
export function drawCard(
    context: CanvasRenderingContext2D,
    credits: string[],
    seconds: number,
    logo: HTMLImageElement | undefined
): void {
    scenery ??= makeScenery();
    context.save();
    context.scale(context.canvas.width / WIDTH, context.canvas.height / HEIGHT);
    drawSky(context, scenery, seconds);
    drawLand(context, scenery, seconds);

    const shown = arrive(seconds, 0, 0.7);
    if (logo) {
        const size = 760 * (0.94 + 0.06 * shown);
        context.globalAlpha = shown;
        context.drawImage(logo, (WIDTH - size) / 2, 545 - size / 2, size, size);
    }
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    const words = arrive(seconds, 0.25, 1);
    context.globalAlpha = words;
    context.translate(0, 36 * (1 - words));
    setText(context, 700, 54, '#fff');
    context.fillText('Made in collaboration with the', WIDTH / 2, 990);
    setText(context, 900, 128, '#f6c445');
    context.fillText('Mountain SOL', WIDTH / 2, 1118);
    context.fillText('School', WIDTH / 2, 1242);
    context.translate(0, -36 * (1 - words));

    // Early, because a music license asks for them to be readable.
    context.globalAlpha = arrive(seconds, 0, 0.5);
    drawCredits(context, credits);
    context.restore();
}
