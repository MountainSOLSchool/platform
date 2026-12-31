import { captionFontOf, DEFAULT_CAPTION_STYLE } from '../content/caption-fonts';
import { musicCredit } from '../content/music';
import type { CaptionStyle, Project, Scene } from '../model';
import { balanceLines, captionsFor, wrapLines } from './captions';
import { drawCard } from './card';
import { cutInto, drawCut } from './cuts';
import { drawEffect } from './effects';
import { loadImage } from './elements';
import { sceneAt } from './time';

const LOGO_URL = '/assets/slingshot/card-logo.webp';
const FONT = 'Archivo, sans-serif';
const FONT_WAIT_MS = 4000;
/** Kept free around captions, as a part of the width. */
const EDGE = 0.02;

/** Anything with a size that a canvas can draw. */
export type Picture = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

export interface CaptionBox {
    /** The middle, in pixels of the canvas like all of these. */
    x: number;
    y: number;
    width: number;
    height: number;
}

let logo: Promise<HTMLImageElement | undefined> | undefined;

/** Loads a caption font for these words. Without it, captions use Archivo. */
export async function loadCaptionFont(
    style: CaptionStyle,
    words: string
): Promise<void> {
    const { family, weight } = captionFontOf(style);
    await loadFont(`${weight} 40px "${family}"`, words);
}

async function loadFont(font: string, words = ''): Promise<void> {
    await Promise.race([
        document.fonts.load(font, `Añ${words}`).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS)),
    ]);
}

/** Everything a drawing needs besides the clips. */
export async function loadDrawingParts(
    project?: Project
): Promise<HTMLImageElement | undefined> {
    logo ??= loadImage(LOGO_URL);
    const [image] = await Promise.all([
        logo,
        loadFont('900 40px Archivo'),
        loadFont('700 40px Archivo'),
        project?.captions &&
            loadCaptionFont(
                project.captionStyle ?? DEFAULT_CAPTION_STYLE,
                project.scenes.map(({ say }) => say).join('')
            ),
    ]);
    if (!image) {
        logo = undefined;
    }
    return image;
}

function sizeOf(picture: Picture): [number, number] {
    if (picture instanceof HTMLVideoElement) {
        return [picture.videoWidth, picture.videoHeight];
    }
    return picture instanceof HTMLImageElement
        ? [picture.naturalWidth, picture.naturalHeight]
        : [picture.width, picture.height];
}

/** Fills the box, cutting off what does not fit. `pan` goes from left to right. */
export function drawCover(
    context: CanvasRenderingContext2D,
    picture: Picture,
    box: { x: number; y: number; width: number; height: number },
    zoom = 1,
    pan = 0.5
): void {
    const [width, height] = sizeOf(picture);
    if (!width || !height) {
        return;
    }
    const scale = Math.max(box.width / width, box.height / height) * zoom;
    const cutWidth = box.width / scale;
    const cutHeight = box.height / scale;
    context.drawImage(
        picture,
        (width - cutWidth) * pan,
        (height - cutHeight) / 2,
        cutWidth,
        cutHeight,
        box.x,
        box.y,
        box.width,
        box.height
    );
}

/** `roundRect` is missing before iOS 16. */
function fillRounded(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
): void {
    const [right, bottom] = [x + width, y + height];
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(right, y, right, bottom, radius);
    context.arcTo(right, bottom, x, bottom, radius);
    context.arcTo(x, bottom, x, y, radius);
    context.arcTo(x, y, right, y, radius);
    context.fill();
}

function setText(
    context: CanvasRenderingContext2D,
    weight: number,
    size: number,
    color: string,
    family = FONT
): void {
    context.font = `${weight} ${size}px ${family}`;
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
}

interface CaptionLayout extends CaptionBox {
    lines: { text: string; width: number }[];
    size: number;
    lineHeight: number;
}

/** Breaks the words into lines that stay in the frame, wherever they sit. */
function layOutCaption(
    context: CanvasRenderingContext2D,
    text: string,
    style: CaptionStyle
): CaptionLayout {
    const { width: frameWidth, height: frameHeight } = context.canvas;
    const { family, weight, scale } = captionFontOf(style);
    const edge = frameWidth * EDGE;
    const angle = (Math.abs(style.tilt) * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const toSide = Math.min(style.x, 1 - style.x) * frameWidth - edge;
    const measure = (line: string) => context.measureText(line).width;

    let size = frameWidth * 0.068;
    for (;;) {
        const lineHeight = size * 1.36;
        const padding = size * 0.7;
        setText(context, weight, size * scale, '#fff', `"${family}", ${FONT}`);
        const room = (toSide * 2 - lineHeight * 2 * sin) / cos - padding;
        // Near a side, half the frame is still better than one word a line.
        const lines = balanceLines(
            text,
            Math.min(frameWidth * 0.8, Math.max(frameWidth * 0.46, room)),
            measure
        ).map((line) => ({ text: line, width: measure(line) + padding }));
        const width = Math.max(...lines.map((line) => line.width));
        const height = lines.length * lineHeight;
        const across = width * cos + height * sin;
        const down = width * sin + height * cos;
        if (across <= frameWidth - edge * 2 && down <= frameHeight - edge * 2) {
            const x = keepInside(style.x, across, frameWidth, edge);
            const y = keepInside(style.y, down, frameHeight, edge);
            return { x, y, width, height, lines, size, lineHeight };
        }
        size *= 0.92;
    }
}

/** The middle of something, moved only as far as needed to show all of it. */
function keepInside(
    part: number,
    length: number,
    frame: number,
    edge: number
): number {
    const least = edge + length / 2;
    return Math.min(frame - least, Math.max(least, frame * part));
}

function captionAt(scene: Scene, localTime: number): string | undefined {
    return captionsFor(scene).find(
        ({ start, end }) => localTime >= start && localTime < end
    )?.text;
}

/** Where the caption is drawn, before its tilt. */
export function captionBox(
    context: CanvasRenderingContext2D,
    project: Project,
    t: number
): CaptionBox | undefined {
    const { index, localTime } = sceneAt(project, t);
    const scene = project.scenes[index];
    const text = scene && project.captions && captionAt(scene, localTime);
    return text
        ? layOutCaption(
              context,
              text,
              project.captionStyle ?? DEFAULT_CAPTION_STYLE
          )
        : undefined;
}

function drawCaption(
    context: CanvasRenderingContext2D,
    text: string,
    style: CaptionStyle
): void {
    const { x, y, lines, size, lineHeight } = layOutCaption(
        context,
        text,
        style
    );
    const { drop } = captionFontOf(style);
    context.save();
    context.translate(x, y);
    context.rotate((style.tilt * Math.PI) / 180);
    const middle = (k: number) => (k - (lines.length - 1) / 2) * lineHeight;
    context.fillStyle = '#102a3a';
    lines.forEach((line, k) =>
        fillRounded(
            context,
            -line.width / 2,
            middle(k) - lineHeight / 2,
            line.width,
            lineHeight,
            size * 0.3
        )
    );
    context.fillStyle = '#fff';
    lines.forEach((line, k) =>
        context.fillText(line.text, 0, middle(k) + size * drop)
    );
    context.restore();
}

export function creditLine(
    project: Project,
    kind: 'photo' | 'video' = 'photo'
): string {
    const credits = project.scenes.flatMap(({ clip }) =>
        clip?.kind === kind && clip.credit ? [clip.credit] : []
    );
    const name = kind === 'photo' ? 'Photos' : 'Clips';
    return credits.length ? `${name}: ${[...new Set(credits)].join(', ')}` : '';
}

function drawClip(
    context: CanvasRenderingContext2D,
    scene: Scene,
    index: number,
    localTime: number,
    picture: Picture
): void {
    const { width, height } = context.canvas;
    const box = { x: 0, y: 0, width, height };
    if (scene.clip?.kind !== 'photo') {
        drawCover(context, picture, box);
        return;
    }
    // An effect sits on a place in the picture, so the picture holds still.
    const progress = scene.effect ? 0.5 : localTime / scene.seconds;
    const isZoomingOut = index % 2 === 1;
    drawCover(
        context,
        picture,
        box,
        1.06 + 0.12 * (isZoomingOut ? 1 - progress : progress),
        isZoomingOut ? progress : 1 - progress
    );
}

/** One moment of a scene, without its caption or the change into it. */
export function drawScene(
    context: CanvasRenderingContext2D,
    project: Project,
    index: number,
    localTime: number,
    picture: Picture | undefined
): void {
    const { width, height } = context.canvas;
    const scene = project.scenes[index];
    context.fillStyle = '#1f6891';
    context.fillRect(0, 0, width, height);
    if (picture) {
        drawEffect(context, project, scene, localTime, () =>
            drawClip(context, scene, index, localTime, picture)
        );
    } else if (!scene.clip) {
        const size = width * 0.11;
        setText(context, 900, size, '#F6C445');
        wrapLines(
            scene.name,
            width * 0.8,
            (line) => context.measureText(line).width
        ).forEach((line, i) =>
            context.fillText(line, width / 2, height * 0.42 + i * size)
        );
    }
}

/**
 * Draws one moment of the video, the same way for the player and the export.
 * `before` is the last picture of the scene before, for the change into this.
 */
export function drawFrame(
    context: CanvasRenderingContext2D,
    project: Project,
    t: number,
    picture: Picture | undefined,
    cardLogo: HTMLImageElement | undefined,
    before?: Picture
): void {
    const { width, height } = context.canvas;
    const { index, localTime } = sceneAt(project, t);
    const scene = project.scenes[index];
    if (!scene) {
        const credits = [
            creditLine(project),
            creditLine(project, 'video'),
            musicCredit(project.music),
        ];
        drawCard(context, credits.filter(Boolean), localTime, cardLogo);
        return;
    }
    const draw = () => drawScene(context, project, index, localTime, picture);
    const cut = cutInto(project, index);
    if (cut && before && localTime < cut.seconds) {
        drawCut(
            context,
            cut.id,
            localTime / cut.seconds,
            () => context.drawImage(before, 0, 0, width, height),
            draw
        );
    } else {
        draw();
    }
    if (project.captions) {
        const text = captionAt(scene, localTime);
        if (text) {
            drawCaption(
                context,
                text,
                project.captionStyle ?? DEFAULT_CAPTION_STYLE
            );
        }
    }
}
