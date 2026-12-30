import type { PhotoClip } from '../model';

// Each name says only what the photo shows, because students choose by it.
const pictures: [file: string, name: string][] = [
    ['creek', 'Walking a flooded trail in the mist'],
    ['mud', 'Students moving logs in the mud'],
    ['planting', 'Students digging up sod'],
    ['bank', 'A creek bank washing away'],
    ['muddy', 'Boots in a muddy creek'],
    ['hands', 'Hands holding something from a creek'],
    ['log', 'Looking under a log'],
    ['trail', 'A class on a trail in early spring'],
    ['mountains', 'Mountains in West Virginia'],
    ['woods', 'Woods in the fall'],
    ['hillside', 'A hillside in summer'],
    ['violets', 'Spring plants and a fern'],
    ['berries', 'Blackberries ripening'],
    ['canopy', 'Birch leaves'],
    ['tracks', 'Animal tracks in the snow'],
];

export function footageClip(file: string): PhotoClip {
    return {
        kind: 'photo',
        src: `/assets/slingshot/footage/${file}.jpg`,
        credit: 'Mountain SOL',
    };
}

export const FOOTAGE = pictures.map(([file, name]) => ({
    name,
    clip: footageClip(file),
}));
