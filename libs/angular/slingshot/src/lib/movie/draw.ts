import type { Project, Scene } from '../model';
import { balanceLines, captionsFor, wrapLines } from './captions';
import { loadImage } from './elements';
import { sceneAt } from './time';

const CARD_URL = '/assets/slingshot/card.jpg';
const FONT = 'Archivo, sans-serif';

/** Anything with a size that a canvas can draw. */
export type Picture = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

let card: Promise<HTMLImageElement | undefined> | undefined;

/** Everything a drawing needs besides the clips. */
export async function loadDrawingParts(): Promise<
    HTMLImageElement | undefined
> {
    const fonts = Promise.all(
        [900, 700].map((weight) =>
            document.fonts.load(`${weight} 40px Archivo`, 'Añ')
        )
    ).catch(() => undefined);
    card ??= loadImage(CARD_URL);
    const [image] = await Promise.all([
        card,
        Promise.race([
            fonts,
            new Promise((resolve) => setTimeout(resolve, 4000)),
        ]),
    ]);
    if (!image) {
        card = undefined;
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
    color: string
): void {
    context.font = `${weight} ${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
}

function drawCaption(
    context: CanvasRenderingContext2D,
    scene: Scene,
    localTime: number
): void {
    const { width, height } = context.canvas;
    const text = captionsFor(scene).find(
        ({ start, end }) => localTime >= start && localTime < end
    )?.text;
    if (!text) {
        return;
    }
    const size = width * 0.068;
    const lineHeight = size * 1.36;
    setText(context, 900, size, '#fff');
    const measure = (line: string) => context.measureText(line).width;
    const lines = balanceLines(text, width * 0.8, measure);
    let y = height * 0.8 - ((lines.length - 1) * lineHeight) / 2;
    for (const line of lines) {
        const boxWidth = measure(line) + size * 0.7;
        context.fillStyle = '#102a3a';
        fillRounded(
            context,
            (width - boxWidth) / 2,
            y - lineHeight / 2,
            boxWidth,
            lineHeight,
            size * 0.3
        );
        context.fillStyle = '#fff';
        context.fillText(line, width / 2, y + size * 0.04);
        y += lineHeight;
    }
}

export function creditLine(project: Project): string {
    const credits = project.scenes.flatMap(({ clip }) =>
        clip?.kind === 'photo' && clip.credit ? [clip.credit] : []
    );
    return credits.length ? `Photos: ${[...new Set(credits)].join(', ')}` : '';
}

function drawCard(
    context: CanvasRenderingContext2D,
    project: Project,
    image: HTMLImageElement | undefined
): void {
    const { width, height } = context.canvas;
    // The color of the card's own edge, so the two become one.
    context.fillStyle = '#002d00';
    context.fillRect(0, 0, width, height);
    if (image) {
        const imageHeight = (width * image.naturalHeight) / image.naturalWidth;
        context.drawImage(image, 0, height * 0.24, width, imageHeight);
    } else {
        setText(context, 900, width * 0.085, '#fff');
        context.fillText('Mountain SOL School', width / 2, height * 0.45);
    }
    const size = width * 0.038;
    setText(context, 700, size, '#fff');
    wrapLines(
        creditLine(project),
        width * 0.84,
        (line) => context.measureText(line).width
    ).forEach((line, i) =>
        context.fillText(line, width / 2, height * 0.76 + i * size * 1.4)
    );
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
    const progress = localTime / scene.seconds;
    const isZoomingOut = index % 2 === 1;
    drawCover(
        context,
        picture,
        box,
        1.06 + 0.12 * (isZoomingOut ? 1 - progress : progress),
        isZoomingOut ? progress : 1 - progress
    );
}

/** Draws one moment of the video, the same way for the player and the export. */
export function drawFrame(
    context: CanvasRenderingContext2D,
    project: Project,
    t: number,
    picture: Picture | undefined,
    cardImage: HTMLImageElement | undefined
): void {
    const { width, height } = context.canvas;
    const { index, localTime } = sceneAt(project, t);
    const scene = project.scenes[index];
    if (!scene) {
        drawCard(context, project, cardImage);
        return;
    }
    context.fillStyle = '#1f6891';
    context.fillRect(0, 0, width, height);
    if (picture) {
        drawClip(context, scene, index, localTime, picture);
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
    if (project.captions) {
        drawCaption(context, scene, localTime);
    }
}
