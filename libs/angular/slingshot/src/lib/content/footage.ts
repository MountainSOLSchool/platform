import type { PhotoClip } from '../model';

export const PHOTO_GROUPS = [
    { id: 'water', name: 'Water' },
    { id: 'plants', name: 'Plants' },
    { id: 'animals', name: 'Animals' },
    { id: 'trails', name: 'Trails' },
    { id: 'land', name: 'Hills, sky and snow' },
    { id: 'people', name: 'Doing things' },
] as const;

export type PhotoGroup = (typeof PHOTO_GROUPS)[number]['id'];

export interface FootagePhoto {
    /** Says only what the photo shows, because students choose by it. */
    name: string;
    group: PhotoGroup;
    /** For the list, which would be slow with the full photos. */
    small: string;
    clip: PhotoClip & { src: string };
}

/** Kept for good, also under the same names: saved projects refer to them. */
const FIRST_FILES = [
    'bank',
    'berries',
    'canopy',
    'creek',
    'hands',
    'hillside',
    'log',
    'mountains',
    'mud',
    'muddy',
    'planting',
    'tracks',
    'trail',
    'violets',
    'woods',
];

type Photos = [file: string, name: string][];

// Where each one comes from is in tools/slingshot-photos/sources.json.
const photos: Record<PhotoGroup, Photos> = {
    water: [
        ['creek', 'Walking a flooded trail in the mist'],
        ['bank', 'A creek bank washing away'],
        ['muddy', 'Boots in a muddy creek'],
        ['hands', 'Hands holding something from a creek'],
        ['mud-log', 'Balancing on a log over the mud'],
        ['wading', 'Wading up a rocky creek'],
        ['creek-crossing', 'Climbing over a log in a creek'],
        ['river', 'A river below wooded hills'],
        ['rope-swing', 'Swinging on a rope over a creek'],
        ['bare-feet', 'Bare feet at the edge of a puddle'],
        ['creek-digging', 'Digging in a muddy creek'],
        ['creek-visit', 'Three kids standing by a creek'],
        ['creek-log', 'A log across a shallow creek'],
    ],
    plants: [
        ['violets', 'Spring plants and a fern'],
        ['berries', 'Blackberries ripening'],
        ['canopy', 'Birch leaves'],
        ['leaf-circle', 'A circle made of fall leaves'],
        ['pink-flower', 'A pink flower on a big leaf'],
        ['mossy-tree', 'A mossy old tree trunk'],
        ['mushroom', 'A mushroom with a wrinkled cap'],
        ['morels', 'Morel mushrooms on a cutting board'],
        ['mushroom-tray', 'Mushrooms spread on a blue tray'],
        ['glass-globe', 'A small plant in a glass globe'],
        ['ground-cover', 'Dry grass and pale ground cover'],
        ['moss-stones', 'Clumps of moss with stones'],
    ],
    animals: [
        ['tracks', 'Animal tracks in the snow'],
        ['inchworm', 'An inchworm on a fingertip'],
        ['ant-farm', 'Tunnels in an ant farm'],
        ['owl', 'A small owl hidden in branches'],
        ['snow-dogs', 'Two dogs running in the snow'],
        ['resting-dog', 'A big dog resting its head'],
        ['tree-dog', 'A dog asleep among the leaves'],
        ['cat', 'A gray striped cat outdoors'],
        ['frog', 'Many hands touching a frog'],
    ],
    trails: [
        ['trail', 'A class on a trail in early spring'],
        ['hillside', 'A hillside in summer'],
        ['evergreens', 'Hikers in rain gear in the woods'],
        ['gravel-road', 'Hikers on a wet gravel road'],
        ['running', 'Running down a leafy trail'],
        ['grassy-road', 'Walking a grassy path by the woods'],
        ['orange-vest', 'An orange vest in the fall woods'],
        ['stone-path', 'A stone path with muddy edges'],
    ],
    land: [
        ['mountains', 'Mountains in West Virginia'],
        ['woods', 'Woods in the fall'],
        ['hilltop', 'A grassy hilltop under a big sky'],
        ['gray-clouds', 'Gray clouds over the hills'],
        ['sunset', 'The sun going down behind trees'],
        ['evening-sky', 'Evening clouds over the hills'],
        ['snowy-woods', 'Snow in an evergreen forest'],
        ['snowy-branches', 'Snow on tangled branches'],
    ],
    people: [
        ['mud', 'Students moving logs in the mud'],
        ['planting', 'Students digging up sod'],
        ['log', 'Looking under a log'],
        ['bucket-pole', 'Carrying a bucket on a pole'],
        ['bucket-grass', 'Carrying a bucket across the grass'],
        ['handful-of-mud', 'A handful of mud'],
        ['net', 'Holding a net over a muddy puddle'],
        ['map', 'A map and a thick red pencil'],
        ['compass', 'A compass on a map'],
        ['sticks', 'Two kids sitting by small sticks'],
        ['charcoal', 'Charcoal on a board in the snow'],
        ['tarp', 'A blue tarp tied up in the woods'],
        ['shelter', 'A small shelter of branches and straw'],
        ['tree-hug', 'Arms around a huge tree trunk'],
        ['parking-lot', 'Kids walking across a parking lot'],
    ],
};

const FOLDER = '/assets/slingshot/footage';

export function footageClip(file: string): FootagePhoto['clip'] {
    const type = FIRST_FILES.includes(file) ? 'jpg' : 'webp';
    return {
        kind: 'photo',
        src: `${FOLDER}/${file}.${type}`,
        credit: 'Mountain SOL',
    };
}

export const FOOTAGE: FootagePhoto[] = PHOTO_GROUPS.flatMap(({ id: group }) =>
    photos[group].map(([file, name]) => ({
        name,
        group,
        small: `${FOLDER}/small/${file}.webp`,
        clip: footageClip(file),
    }))
);

export const FIRST_PHOTOS = FIRST_FILES.map(footageClip);
