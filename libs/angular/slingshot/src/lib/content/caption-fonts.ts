import type { CaptionStyle } from '../model';

export interface CaptionFont {
    id: string;
    name: string;
    /** For CSS and for the canvas. */
    family: string;
    weight: number;
    /** Makes letters look about as large as Archivo's at the same size. */
    scale: number;
    /** Moves letters down to the middle of their box, as a part of their size. */
    drop: number;
}

/** The files are in `screens/styles/caption-fonts*.css`. */
export const CAPTION_FONTS: CaptionFont[] = [
    {
        id: 'archivo',
        name: 'Standard',
        family: 'Archivo',
        weight: 900,
        scale: 1,
        drop: 0.04,
    },
    {
        id: 'round',
        name: 'Round',
        family: 'Baloo 2',
        weight: 800,
        scale: 1.08,
        drop: 0.12,
    },
    {
        id: 'poster',
        name: 'Poster',
        family: 'Anton',
        weight: 400,
        scale: 1.12,
        drop: 0.15,
    },
    {
        id: 'marker',
        name: 'Marker',
        family: 'Caveat Brush',
        weight: 400,
        scale: 1.28,
        drop: 0.04,
    },
    {
        id: 'book',
        name: 'Book',
        family: 'DM Serif Display',
        weight: 400,
        scale: 1.1,
        drop: 0.04,
    },
    {
        id: 'typewriter',
        name: 'Typewriter',
        family: 'Courier Prime',
        weight: 700,
        scale: 0.95,
        drop: 0.07,
    },
];

export function captionFontOf({ font }: CaptionStyle): CaptionFont {
    return CAPTION_FONTS.find(({ id }) => id === font) ?? CAPTION_FONTS[0];
}

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
    font: 'archivo',
    x: 0.5,
    y: 0.8,
    tilt: 0,
};

/** Far enough to look playful, and still easy to read. */
export const MAX_TILT = 15;
export const CAPTION_AREA = { left: 0.2, right: 0.8, top: 0.12, bottom: 0.88 };
