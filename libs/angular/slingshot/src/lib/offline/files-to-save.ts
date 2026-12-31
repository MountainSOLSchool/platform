import { FIRST_PHOTOS, FOOTAGE } from '../content/footage';

const ASSETS = '/assets/slingshot/';

/**
 * Every file in `src/assets` except the licenses and most full Mountain SOL
 * photos. A test fails when another one is missing here. The first photos are
 * saved because projects used them before the rest were there. `sw.js` keeps
 * the others once they are used. Of the music that's only the list: a picked
 * song is kept with the project.
 */
export const FILES_TO_SAVE = [
    'card-logo.webp',
    'music.json',
    'logo.png',
    ...FOOTAGE.map(({ small }) => small.replace(ASSETS, '')),
    ...FIRST_PHOTOS.map(({ src }) => src.replace(ASSETS, '')),
    ...[
        'anton',
        'baloo-2',
        'caveat-brush',
        'courier-prime',
        'dm-serif-display',
    ].flatMap((name) => [
        `fonts/${name}-latin.woff2`,
        `fonts/${name}-latin-ext.woff2`,
    ]),
    ...[
        'bags',
        'bank',
        'bats',
        'batteries',
        'blower',
        'bog',
        'bottle',
        'burn',
        'bus',
        'car',
        'classroom',
        'crayfish',
        'crossing',
        'dogs',
        'drafts',
        'drain',
        'firefly',
        'flood',
        'forks',
        'heat',
        'hellbender',
        'hemlock',
        'lawn',
        'lunch',
        'maple',
        'mayfly',
        'meds',
        'menu',
        'microfiber',
        'monitor',
        'orange',
        'paper',
        'phones',
        'ramps',
        'repair',
        'salt',
        'shirt',
        'smoke',
        'solar',
        'spruce',
    ].map((id) => `ideas/${id}.svg`),
];
