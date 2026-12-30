import type { CaptionStyle } from '../model';

export interface CaptionFont {
    id: string;
    name: string;
    /** For CSS and for the canvas. */
    family: string;
    weight: number;
}

export const CAPTION_FONTS: CaptionFont[] = [
    { id: 'archivo', name: 'Archivo', family: 'Archivo', weight: 900 },
];

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
    font: 'archivo',
    x: 0.5,
    y: 0.8,
    tilt: 0,
};

/** Far enough to look playful, and still easy to read. */
export const MAX_TILT = 15;
export const CAPTION_AREA = { left: 0.2, right: 0.8, top: 0.12, bottom: 0.88 };
