/**
 * Writes the list of music students can search in the Slingshot video maker.
 *
 *   node tools/slingshot-music/build-list.mjs
 *
 * Kevin MacLeod's own catalog says what each piece is and that it's CC BY 4.0.
 * His site doesn't let other pages read its files, the Internet Archive does,
 * so a piece is listed only when both have it with the same title and length.
 * No music is stored here: phones open it from the Archive.
 */
import { writeFile } from 'node:fs/promises';

const CATALOG = 'https://incompetech.com/music/royalty-free/pieces.json';
const ITEM = 'KevinMacLeod_2019-04_Discography';
const LICENSE = 'https://creativecommons.org/licenses/by/4.0/';
const OUTPUT = 'libs/angular/slingshot/src/assets/music.json';
const SHORTEST = 45;
/** The same recording, give or take silence at the end. */
const LENGTH_SLACK = 3;

/** Students' words for the composer's. */
const MOODS = {
    Calm: ['Calming', 'Relaxed'],
    Hopeful: ['Bright', 'Uplifting'],
    Playful: ['Bouncy', 'Humorous'],
    Energetic: ['Driving', 'Grooving', 'Action'],
    Serious: ['Somber', 'Intense', 'Suspenseful', 'Epic'],
    Mysterious: ['Mysterious', 'Mystical'],
};
const LEFT_OUT_FEELS = ['Aggressive', 'Unnerving', 'Eerie'];
const LEFT_OUT =
    /horror|scary|creepy|zombie|terror|murder|kill|hitman|gun\b|funeral|blood|death|dead|devil|demon|evil|hell\b|satan|sex|drunk|beer|bourbon|barroom|pub\b|whisk|vodka|drug|crunk|spazz|nasty|vegas|lovin|smok|weapon|christmas|santa|jingle|holiday|holy night|bethlehem|angels we|noel|child is this|silent night|sugar plum|bridal|halloween|hanukk|advertis|\bads?\b|vocal|voice|lyric|sings?\b|singing|distressed/i;

const plain = (text) =>
    text
        .normalize('NFD')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
const seconds = (clock) =>
    clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
const words = (list) =>
    (list ?? '')
        .split(',')
        .map((word) => word.trim())
        .filter(Boolean);

async function json(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
}

const [catalog, { files }] = await Promise.all([
    json(CATALOG),
    json(`https://archive.org/metadata/${ITEM}`),
]);
const pieces = new Map(catalog.map((piece) => [plain(piece.title), piece]));

const tracks = new Map();
for (const { name, length } of files) {
    if (!name.endsWith('.mp3')) continue;
    const title = name.replace(/^.* - \d+ - /, '').slice(0, -4);
    const piece = pieces.get(plain(title));
    if (!piece || piece.license !== LICENSE || tracks.has(piece.title)) {
        continue;
    }
    const duration = seconds(piece.length);
    const feels = words(piece.feel);
    const about = `${piece.title} ${piece.description} ${piece.instruments}`;
    if (
        duration < SHORTEST ||
        Math.abs(duration - Number(length)) > LENGTH_SLACK ||
        feels.some((feel) => LEFT_OUT_FEELS.includes(feel)) ||
        LEFT_OUT.test(about)
    ) {
        continue;
    }
    const moods = Object.keys(MOODS).filter((mood) =>
        MOODS[mood].some((feel) => feels.includes(feel))
    );
    if (!moods.length) continue;
    tracks.set(piece.title, {
        id: plain(piece.title),
        name: piece.title,
        moods,
        instruments: words(piece.instruments),
        duration,
        path: name,
    });
}

const list = {
    artist: 'Kevin MacLeod',
    license: 'CC BY 4.0',
    base: `https://archive.org/download/${ITEM}/`,
    tracks: [...tracks.values()].sort((a, b) => a.name.localeCompare(b.name)),
};
await writeFile(OUTPUT, `${JSON.stringify(list)}\n`);
console.log(`${list.tracks.length} tracks in ${OUTPUT}`);
