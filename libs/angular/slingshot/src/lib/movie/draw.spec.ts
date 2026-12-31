import { CAPTION_FONTS, MAX_TILT } from '../content/caption-fonts';
import type { CaptionStyle, Project } from '../model';
import { captionBox, creditLine, drawFrame } from './draw';
import { testProject } from './testing';

const WIDTH = 540;
const HEIGHT = 960;

/** Letters are half as wide as they are high, which is close enough here. */
function fakeContext() {
    const drawn: { text: string; alpha: number; size: number }[] = [];
    const gradient = { addColorStop: jest.fn() };
    const context = {
        canvas: { width: WIDTH, height: HEIGHT },
        font: '',
        globalAlpha: 1,
        measureText: (text: string) => ({ width: text.length * size() * 0.5 }),
        fillText: (text: string) =>
            drawn.push({ text, alpha: context.globalAlpha, size: size() }),
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
        ...Object.fromEntries(
            [
                'arc',
                'arcTo',
                'beginPath',
                'drawImage',
                'fill',
                'fillRect',
                'moveTo',
                'restore',
                'rotate',
                'save',
                'scale',
                'translate',
            ].map((name) => [name, jest.fn()])
        ),
    };
    const size = () => Number(/([\d.]+)px/.exec(context.font)?.[1]);
    return { context: context as unknown as CanvasRenderingContext2D, drawn };
}

function captioned(say: string, captionStyle?: CaptionStyle): Project {
    return { ...testProject([{ say, seconds: 1 }]), captionStyle };
}

beforeAll(() => {
    Object.assign(globalThis, {
        Path2D: class {
            moveTo = jest.fn();
            lineTo = jest.fn();
            quadraticCurveTo = jest.fn();
            closePath = jest.fn();
            rect = jest.fn();
        },
    });
});

describe('captions', () => {
    const words =
        'Unfortunately biodiversity everywhere downstream disappears.';

    it.each(CAPTION_FONTS.map(({ id }) => id))(
        'keeps long words in the frame at every place and tilt in %s',
        (font) => {
            const { context } = fakeContext();
            for (const x of [0.2, 0.35, 0.5, 0.8]) {
                for (const y of [0.12, 0.5, 0.88]) {
                    for (const tilt of [-MAX_TILT, -4, 0, 9, MAX_TILT]) {
                        const box = captionBox(
                            context,
                            captioned(words, { font, x, y, tilt }),
                            0.5
                        );
                        if (!box) throw new Error('No caption');
                        const angle = (Math.abs(tilt) * Math.PI) / 180;
                        const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
                        const across = (box.width * cos + box.height * sin) / 2;
                        const down = (box.width * sin + box.height * cos) / 2;
                        expect(box.x - across).toBeGreaterThanOrEqual(0);
                        expect(box.x + across).toBeLessThanOrEqual(WIDTH);
                        expect(box.y - down).toBeGreaterThanOrEqual(0);
                        expect(box.y + down).toBeLessThanOrEqual(HEIGHT);
                    }
                }
            }
        }
    );

    it('makes a word smaller when it is wider than the frame', () => {
        const { context, drawn } = fakeContext();
        drawFrame(
            context,
            captioned('Pneumonoultramicroscopicsilicovolcanoconiosis'),
            0.5,
            undefined,
            undefined
        );
        const caption = drawn.at(-1);
        expect(caption?.text).toContain('Pneumono');
        expect(caption?.size).toBeLessThan(WIDTH * 0.068);
    });

    it('stays where captions always were when no look is chosen', () => {
        const { context } = fakeContext();
        const box = captionBox(context, captioned('Our creek'), 0.5);
        expect(box).toMatchObject({ x: WIDTH / 2, y: HEIGHT * 0.8 });
    });

    it('draws nothing when captions are off', () => {
        const { context } = fakeContext();
        const project = { ...captioned('Our creek'), captions: false };
        expect(captionBox(context, project, 0.5)).toBeUndefined();
    });
});

describe('the card at the end', () => {
    const photo = (credit: string) => ({
        clip: { kind: 'photo' as const, credit },
    });

    function drawnAt(seconds: number, project: Project) {
        const { context, drawn } = fakeContext();
        const start = project.scenes.reduce((sum, s) => sum + s.seconds, 0);
        drawFrame(context, project, start + seconds, undefined, undefined);
        return drawn;
    }

    it('names each photographer once', () => {
        const project = testProject([photo('Ana'), photo('Ben'), photo('Ana')]);
        expect(creditLine(project)).toBe('Photos: Ana, Ben');
    });

    it('says who the video was made with', () => {
        const words = drawnAt(2, testProject([{}])).map(({ text }) => text);
        expect(words.join(' ')).toBe(
            'Made in collaboration with Mountain SOL School'
        );
    });

    it('shows every credit in full within half a second', () => {
        const names = Array.from({ length: 12 }, (_, k) => `Photographer ${k}`);
        const credits = drawnAt(0.5, testProject(names.map(photo))).slice(3);
        expect(credits.map(({ text }) => text).join(' ')).toBe(
            `Photos: ${names.join(', ')}`
        );
        for (const { alpha, size } of credits) {
            expect(alpha).toBe(1);
            expect(size).toBeGreaterThanOrEqual(24);
        }
    });

    it('holds still after 1.2 seconds', () => {
        const project = testProject([photo('Ana')]);
        expect(drawnAt(1.2, project)).toEqual(drawnAt(2.9, project));
    });
});

it('credits free clips apart from photos', () => {
    const project = testProject([
        { clip: { kind: 'photo', src: 'a', credit: 'Mountain SOL' } },
        {
            clip: {
                kind: 'video',
                key: 'k',
                duration: 8,
                start: 0,
                poster: '',
                credit: 'National Park Service',
            },
        },
    ]);
    expect(creditLine(project)).toBe('Photos: Mountain SOL');
    expect(creditLine(project, 'video')).toBe('Clips: National Park Service');
});
