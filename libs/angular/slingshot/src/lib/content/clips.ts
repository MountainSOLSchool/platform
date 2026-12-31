import { solFirebaseConfig } from '@sol/ts/firebase/firebase-config';
import { ideaOf } from './ideas';

export const CLIP_GROUPS = [
    { id: 'animals', name: 'Animals' },
    { id: 'water', name: 'Creeks and rivers' },
    { id: 'plants', name: 'Plants' },
    { id: 'disaster', name: 'Fires and floods' },
    { id: 'land', name: 'Land and weather' },
] as const;

export type ClipGroup = (typeof CLIP_GROUPS)[number]['id'];

export interface FreeClip {
    /** Its name in storage. Never reuse one: phones keep files for a year. */
    file: string;
    /** Says only what it shows, because students choose by it. */
    name: string;
    /** Where it was filmed, so nobody takes it for home. */
    place: string;
    group: ClipGroup;
    seconds: number;
    /** Ids of ideas it can help tell about. */
    topics: string[];
    /** The page of the original, which says that it is public domain. */
    source: string;
}

export const CLIP_CREDIT = 'National Park Service';

/**
 * Only public domain footage: National Geographic wants everything to be
 * "original or copyright-free". `tools/slingshot-clips/README.md` tells how to
 * add more, and that each project's storage needs its own copy.
 */
export const FREE_CLIPS: FreeClip[] = [
    {
        file: 'bat-freed-net',
        name: 'A bat being freed from a net',
        place: 'Nebraska',
        group: 'animals',
        seconds: 8.0,
        topics: ['bats'],
        source: 'https://archive.org/details/nps-video-home-bat-study-at-homestead',
    },
    {
        file: 'cutthroat-trout-holding-still',
        name: 'A cutthroat trout holding still in the current',
        place: 'Yellowstone, Wyoming',
        group: 'animals',
        seconds: 8.0,
        topics: ['trout'],
        source: 'https://archive.org/details/nps-video-yell-cutthroat-trout',
    },
    {
        file: 'chorus-frog-calling',
        name: 'A chorus frog calling',
        place: 'Yellowstone, Wyoming',
        group: 'animals',
        seconds: 8.0,
        topics: ['crossing'],
        source: 'https://archive.org/details/nps-video-yell-chorus-frog',
    },
    {
        file: 'herring-swimming-upstream',
        name: 'Herring swimming upstream',
        place: 'Washington, DC',
        group: 'animals',
        seconds: 8.0,
        topics: ['trout', 'bank'],
        source: 'https://archive.org/details/nps-video-rocr-herring-migration-in-rock-creek-park-2022',
    },
    {
        file: 'shady-creek',
        name: 'A shady creek',
        place: 'Redwoods, California',
        group: 'water',
        seconds: 8.0,
        topics: ['mayfly', 'bank'],
        source: 'https://archive.org/details/nps-video-redw-prairie-creek-montage',
    },
    {
        file: 'shallow-creek-gravel',
        name: 'A shallow creek over gravel',
        place: 'Redwoods, California',
        group: 'water',
        seconds: 8.0,
        topics: ['mayfly', 'bank'],
        source: 'https://archive.org/details/nps-video-redw-prairie-creek-montage',
    },
    {
        file: 'mist-great-falls',
        name: 'Mist over Great Falls',
        place: 'Great Falls, Virginia',
        group: 'water',
        seconds: 8.0,
        topics: ['flood', 'drain'],
        source: 'https://archive.org/details/nps-video-grfa-great-falls-park-b-roll-package',
    },
    {
        file: 'great-falls-fall',
        name: 'Great Falls in the fall',
        place: 'Great Falls, Virginia',
        group: 'water',
        seconds: 8.0,
        topics: ['flood', 'drain'],
        source: 'https://archive.org/details/nps-video-grfa-great-falls-park-b-roll-package',
    },
    {
        file: 'waterfall-boulders',
        name: 'A waterfall between boulders',
        place: 'Grand Canyon, Arizona',
        group: 'water',
        seconds: 8.0,
        topics: ['mayfly'],
        source: 'https://archive.org/details/nps-video-grca-split-rock-falls---b-roll-video',
    },
    {
        file: 'planned-fire-forest-floor',
        name: 'A planned fire along the forest floor',
        place: 'Grand Canyon, Arizona',
        group: 'disaster',
        seconds: 8.0,
        topics: ['smoke'],
        source: 'https://archive.org/details/nps-video-grca-conducting-a-prescribed-fire-b-roll-video',
    },
    {
        file: 'flames-dry-needles',
        name: 'Flames moving through dry needles',
        place: 'Grand Canyon, Arizona',
        group: 'disaster',
        seconds: 5.5,
        topics: ['smoke', 'burn'],
        source: 'https://archive.org/details/nps-video-grca-conducting-a-prescribed-fire-b-roll-video',
    },
    {
        file: 'firefighter-walking-smoke',
        name: 'A firefighter walking through smoke',
        place: 'Grand Canyon, Arizona',
        group: 'disaster',
        seconds: 8.0,
        topics: ['smoke'],
        source: 'https://archive.org/details/nps-video-grca-conducting-a-prescribed-fire-b-roll-video',
    },
    {
        file: 'fire-smoke-tree-trunks',
        name: 'Fire and smoke between tree trunks',
        place: 'Grand Canyon, Arizona',
        group: 'disaster',
        seconds: 8.0,
        topics: ['smoke'],
        source: 'https://archive.org/details/nps-video-grca-conducting-a-prescribed-fire-b-roll-video',
    },
    {
        file: 'muddy-flood-water-wash',
        name: 'Muddy flood water coming down a wash',
        place: 'Capitol Reef, Utah',
        group: 'disaster',
        seconds: 8.0,
        topics: ['flood', 'bank'],
        source: 'https://archive.org/details/nps-video-care-flash-flood',
    },
    {
        file: 'flash-flood',
        name: 'A flash flood',
        place: 'Capitol Reef, Utah',
        group: 'disaster',
        seconds: 8.0,
        topics: ['flood', 'bank'],
        source: 'https://archive.org/details/nps-video-care-flash-flood',
    },
    {
        file: 'flooded-river-cutting-bank',
        name: 'A flooded river cutting into its bank',
        place: 'Yellowstone, Wyoming',
        group: 'disaster',
        seconds: 8.0,
        topics: ['flood', 'bank'],
        source: 'https://archive.org/details/nps-video-yell-minute-out-in-it-flood-event-june-13-2022',
    },
    {
        file: 'road-washed-out-flood',
        name: 'A road washed out by a flood',
        place: 'Yellowstone, Wyoming',
        group: 'disaster',
        seconds: 8.0,
        topics: ['flood'],
        source: 'https://archive.org/details/nps-video-yell-minute-out-in-it-flood-event-june-13-2022',
    },
    {
        file: 'broken-road-flood',
        name: 'A broken road after a flood',
        place: 'Yellowstone, Wyoming',
        group: 'disaster',
        seconds: 8.0,
        topics: ['flood'],
        source: 'https://archive.org/details/nps-video-yell-minute-out-in-it-flood-event-june-13-2022',
    },
    {
        file: 'honey-bees-door-hive',
        name: 'Honey bees at the door of a hive',
        place: 'Michigan',
        group: 'animals',
        seconds: 8.0,
        topics: ['lawn'],
        source: 'https://archive.org/details/nps-video-kewe-honey-bees-and-an-intruder',
    },
    {
        file: 'bumblebee-purple-flower',
        name: 'A bumblebee on a purple flower',
        place: 'South Dakota',
        group: 'animals',
        seconds: 7.9,
        topics: ['lawn', 'monarch'],
        source: 'https://archive.org/details/nps-video-wica-buzzing-bee',
    },
    {
        file: 'newly-planted-pine-seedling',
        name: 'A newly planted pine seedling',
        place: 'Yellowstone, Wyoming',
        group: 'plants',
        seconds: 4.0,
        topics: ['spruce', 'hemlock'],
        source: 'https://archive.org/details/nps-video-yell-minute-out-in-it-planting-whitebark-pine-seedlings',
    },
    {
        file: 'great-blue-heron-green',
        name: 'A great blue heron in a green pond',
        place: 'Cuyahoga Valley, Ohio',
        group: 'animals',
        seconds: 8.0,
        topics: ['bog', 'crossing'],
        source: 'https://archive.org/details/nps-video-cuva-wetland-sights-and-sounds',
    },
    {
        file: 'great-blue-heron-hunting',
        name: 'A great blue heron hunting',
        place: 'Cuyahoga Valley, Ohio',
        group: 'animals',
        seconds: 8.0,
        topics: ['bog', 'crossing'],
        source: 'https://archive.org/details/nps-video-cuva-wetland-sights-and-sounds',
    },
    {
        file: 'ducks-pond',
        name: 'Ducks on a pond',
        place: 'Cuyahoga Valley, Ohio',
        group: 'animals',
        seconds: 8.0,
        topics: ['bog'],
        source: 'https://archive.org/details/nps-video-cuva-wetland-sights-and-sounds',
    },
    {
        file: 'turtle-sun-log',
        name: 'A turtle in the sun on a log',
        place: 'Cuyahoga Valley, Ohio',
        group: 'animals',
        seconds: 8.0,
        topics: ['bog'],
        source: 'https://archive.org/details/nps-video-cuva-wetland-sights-and-sounds',
    },
    {
        file: 'snow-falling-pine-tree',
        name: 'Snow falling on a pine tree',
        place: 'Yellowstone, Wyoming',
        group: 'land',
        seconds: 8.0,
        topics: ['salt', 'maple'],
        source: 'https://archive.org/details/nps-video-yell-snow-falling',
    },
    {
        file: 'snow-fallen-tree',
        name: 'Snow on a fallen tree',
        place: 'Grand Canyon, Arizona',
        group: 'land',
        seconds: 8.0,
        topics: ['salt', 'maple'],
        source: 'https://archive.org/details/nps-video-grca-winter-forest-scene',
    },
    {
        file: 'rain-woods',
        name: 'Rain in the woods',
        place: 'Natchez Trace, Mississippi',
        group: 'land',
        seconds: 8.0,
        topics: ['spruce', 'bare'],
        source: 'https://archive.org/details/nps-video-natr-rain-on-the-old-trace',
    },
    {
        file: 'rain-land',
        name: 'Rain moving over the land',
        place: 'Grand Canyon, Arizona',
        group: 'land',
        seconds: 8.0,
        topics: ['flood'],
        source: 'https://archive.org/details/nps-video-grca-time-lapse-video-of-rain-moving-through-grand-canyon---b-roll-video',
    },
    {
        file: 'cardinal-snow',
        name: 'A cardinal in the snow',
        place: 'Kansas',
        group: 'animals',
        seconds: 8.0,
        topics: ['lawn'],
        source: 'https://archive.org/details/nps-video-tapr-birds-filling-up',
    },
    {
        file: 'road-woods',
        name: 'A road through the woods',
        place: 'Greenbelt, Maryland',
        group: 'land',
        seconds: 8.0,
        topics: ['monitor'],
        source: 'https://archive.org/details/nps-video-gree-greenbelt-park-b-roll-package',
    },
    {
        file: 'path-woods',
        name: 'A path through the woods',
        place: 'Greenbelt, Maryland',
        group: 'land',
        seconds: 6.7,
        topics: ['bare'],
        source: 'https://archive.org/details/nps-video-gree-greenbelt-park-b-roll-package',
    },
    {
        file: 'looking-trees',
        name: 'Looking up into the trees',
        place: 'Greenbelt, Maryland',
        group: 'plants',
        seconds: 8.0,
        topics: ['spruce', 'hemlock'],
        source: 'https://archive.org/details/nps-video-gree-greenbelt-park-b-roll-package',
    },
    {
        file: 'mountain-laurel-bloom',
        name: 'Mountain laurel in bloom',
        place: 'Greenbelt, Maryland',
        group: 'plants',
        seconds: 8.0,
        topics: ['lawn', 'monarch'],
        source: 'https://archive.org/details/nps-video-gree-greenbelt-park-b-roll-package',
    },
    {
        file: 'mountain-laurel-close',
        name: 'Mountain laurel, close up',
        place: 'Greenbelt, Maryland',
        group: 'plants',
        seconds: 8.0,
        topics: ['lawn'],
        source: 'https://archive.org/details/nps-video-gree-greenbelt-park-b-roll-package',
    },
    {
        file: 'kayaks-green-river',
        name: 'Kayaks on a green river',
        place: 'Cuyahoga Valley, Ohio',
        group: 'water',
        seconds: 8.0,
        topics: ['bottle'],
        source: 'https://archive.org/details/nps-video-cuva-cuyahoga-valley-b-roll-2021',
    },
    {
        file: 'fall-trees-beside-road',
        name: 'Fall trees beside a road',
        place: 'Great Smoky Mountains',
        group: 'land',
        seconds: 8.0,
        topics: ['maple'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'yellow-fall-leaves',
        name: 'Yellow fall leaves',
        place: 'Great Smoky Mountains',
        group: 'plants',
        seconds: 8.0,
        topics: ['maple', 'bare'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'waterfall-woods',
        name: 'A waterfall in the woods',
        place: 'Great Smoky Mountains',
        group: 'water',
        seconds: 8.0,
        topics: ['hellbender', 'mayfly'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'white-water-rocks',
        name: 'White water over rocks',
        place: 'Great Smoky Mountains',
        group: 'water',
        seconds: 5.2,
        topics: ['hellbender', 'mayfly'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'leaves-clear-water',
        name: 'Leaves under clear water',
        place: 'Great Smoky Mountains',
        group: 'water',
        seconds: 8.0,
        topics: ['mayfly'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'mountain-evening-light',
        name: 'A mountain in evening light',
        place: 'Great Smoky Mountains',
        group: 'land',
        seconds: 8.0,
        topics: ['spruce'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'tall-grass-wind',
        name: 'Tall grass in the wind',
        place: 'Great Smoky Mountains',
        group: 'plants',
        seconds: 8.0,
        topics: ['lawn', 'menu', 'monarch'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'dry-thistle-heads',
        name: 'Dry thistle heads',
        place: 'Great Smoky Mountains',
        group: 'plants',
        seconds: 8.0,
        topics: ['lawn'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'evening-light-mountain-meadow',
        name: 'Evening light on a mountain meadow',
        place: 'Great Smoky Mountains',
        group: 'land',
        seconds: 8.0,
        topics: ['spruce'],
        source: 'https://archive.org/details/nps-video-grsm-fall-b-roll',
    },
    {
        file: 'elk-fall',
        name: 'Elk in the fall',
        place: 'Rocky Mountains, Colorado',
        group: 'animals',
        seconds: 8.0,
        topics: ['menu'],
        source: 'https://archive.org/details/nps-video-romo-b-roll-elk-in-autumn-in-rocky-mountain-national-park',
    },
    {
        file: 'harpers-ferry-above',
        name: 'Harpers Ferry from above',
        place: 'Harpers Ferry, West Virginia',
        group: 'land',
        seconds: 8.0,
        topics: ['bottle', 'flood'],
        source: 'https://archive.org/details/nps-video-hafe-harpers-ferry-national-historical-park-b-roll-package',
    },
    {
        file: 'where-two-rivers-meet',
        name: 'Where two rivers meet',
        place: 'Harpers Ferry, West Virginia',
        group: 'water',
        seconds: 5.4,
        topics: ['bottle', 'meds'],
        source: 'https://archive.org/details/nps-video-hafe-harpers-ferry-national-historical-park-b-roll-package',
    },
    {
        file: 'bridge-river',
        name: 'A bridge over the river',
        place: 'Harpers Ferry, West Virginia',
        group: 'water',
        seconds: 8.0,
        topics: ['bottle', 'flood'],
        source: 'https://archive.org/details/nps-video-hafe-harpers-ferry-national-historical-park-b-roll-package',
    },
    {
        file: 'fast-mountain-stream',
        name: 'A fast mountain stream',
        place: 'Rocky Mountains, Colorado',
        group: 'water',
        seconds: 8.0,
        topics: ['mayfly', 'trout'],
        source: 'https://archive.org/details/nps-video-romo-b-roll-water-flowing-in-a-mountain-stream-in-summer-in-rocky-mountain-national-park',
    },
    {
        file: 'water-sliding-mossy-rock',
        name: 'Water sliding down mossy rock',
        place: 'Delaware Water Gap',
        group: 'water',
        seconds: 3.3,
        topics: ['hellbender', 'mayfly'],
        source: 'https://archive.org/details/nps-video-dewa-waterfalls-delaware-water-gap-national-recreation-area',
    },
    {
        file: 'tall-waterfall-woods',
        name: 'A tall waterfall in the woods',
        place: 'Delaware Water Gap',
        group: 'water',
        seconds: 3.8,
        topics: ['hellbender'],
        source: 'https://archive.org/details/nps-video-dewa-waterfalls-delaware-water-gap-national-recreation-area',
    },
    {
        file: 'bottom-waterfall',
        name: 'The bottom of a waterfall',
        place: 'Delaware Water Gap',
        group: 'water',
        seconds: 4.8,
        topics: ['drain'],
        source: 'https://archive.org/details/nps-video-dewa-waterfalls-delaware-water-gap-national-recreation-area',
    },
    {
        file: 'waterfall-cliff',
        name: 'A waterfall down a cliff',
        place: 'Delaware Water Gap',
        group: 'water',
        seconds: 4.3,
        topics: ['mayfly'],
        source: 'https://archive.org/details/nps-video-dewa-waterfalls-delaware-water-gap-national-recreation-area',
    },
];

/** This address lets a page read the file, which storage's usual one doesn't. */
export function clipUrl({ file }: FreeClip, kind: 'mp4' | 'jpg'): string {
    const name = encodeURIComponent(`slingshot/clips/${file}.${kind}`);
    return `https://storage.googleapis.com/storage/v1/b/${solFirebaseConfig.storageBucket}/o/${name}?alt=media`;
}

const split = (text: string): string[] =>
    text
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);

/** What a student may type to find it, from the closest to the widest. */
function wordsOf({ name, place, group, topics }: FreeClip): string[][] {
    const groupName = CLIP_GROUPS.find(({ id }) => id === group)?.name ?? '';
    const topicNames = topics.map((id) => ideaOf(id)?.name).join(' ');
    return [split(name), split(place), split(topicNames), split(groupName)];
}

/** 0 when the name says it all, more the further away it is. */
function distance(clip: FreeClip, wanted: string[]): number {
    const words = wordsOf(clip);
    return wanted.reduce((sum, start) => {
        const k = words.findIndex((some) =>
            some.some((word) => word.startsWith(start))
        );
        return sum + (k < 0 ? Infinity : k);
    }, 0);
}

/** Those for the student's topic first, or the closest ones in a search. */
export function clipsFor(
    ideaId: string,
    { group, search = '' }: { group?: ClipGroup; search?: string } = {}
): FreeClip[] {
    // "creeks" finds "creek" as well, and "bu" is enough for "bumblebee".
    const wanted = split(search).map((word) =>
        word.length > 3 ? word.replace(/s$/, '') : word
    );
    const topicFirst = ({ topics }: FreeClip) =>
        topics.includes(ideaId) ? 0 : 1;
    return FREE_CLIPS.filter((clip) => !group || clip.group === group)
        .map((clip) => ({ clip, far: distance(clip, wanted) }))
        .filter(({ far }) => far < Infinity)
        .sort(
            (a, b) => a.far - b.far || topicFirst(a.clip) - topicFirst(b.clip)
        )
        .map(({ clip }) => clip);
}
