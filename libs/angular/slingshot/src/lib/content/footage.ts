import type { PhotoClip } from '../model';

const pictures: [file: string, name: string][] = [
    ['creek', 'Creek trail in the rain'],
    ['planting', 'Planting on the bank'],
    ['mud', 'Working in the wet meadow'],
    ['violets', 'Violets'],
    ['log', 'Looking under a log'],
    ['trail', 'Smoky trail'],
    ['canopy', 'Birch leaves'],
    ['hillside', 'Summer hillside'],
    ['berries', 'Red berries'],
    ['tracks', 'Tracks in snow'],
    ['autumn', 'Fall leaves'],
    ['sunleaves', 'Sun through leaves'],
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
