import type { Music } from '../model';

/** A recording by a person. National Geographic advises against AI music. */
export interface Song {
    id: string;
    name: string;
    artist: string;
    license: string;
    moods: string[];
    instruments: string[];
    duration: number;
    /** On the Internet Archive. Only asked for once a student taps a song. */
    url: string;
}

/** `assets/music.json`, made by `tools/slingshot-music/build-list.mjs`. */
export interface SongList {
    artist: string;
    license: string;
    base: string;
    tracks: (Pick<
        Song,
        'id' | 'name' | 'moods' | 'instruments' | 'duration'
    > & { path: string })[];
}

export const MOODS = [
    'Calm',
    'Hopeful',
    'Playful',
    'Energetic',
    'Serious',
    'Mysterious',
];

const GOES_UNDER_A_VOICE = ['Calm', 'Hopeful'];
const FITS_THE_HILLS = /guitar|banjo|fiddle|mandolin|dulcimer|harp|piano/i;
const COVERS_A_VOICE = /drum kit|synth|choir|electronic|trumpet/i;

export function songsOf({ tracks, base, ...credit }: SongList): Song[] {
    return tracks
        .map(({ path, ...track }) => ({
            ...track,
            ...credit,
            url: base + path.split('/').map(encodeURIComponent).join('/'),
        }))
        .sort((a, b) => suits(b) - suits(a));
}

/** Nobody looks through hundreds, so the likely ones come first. */
function suits({ moods, instruments }: Song): number {
    const all = instruments.join();
    return (
        moods.filter((mood) => GOES_UNDER_A_VOICE.includes(mood)).length +
        (FITS_THE_HILLS.test(all) ? 2 : 0) -
        (COVERS_A_VOICE.test(all) ? 2 : 0)
    );
}

export async function loadSongs(): Promise<Song[]> {
    const response = await fetch('/assets/slingshot/music.json');
    if (!response.ok) throw new Error(`No music list: ${response.status}`);
    return songsOf((await response.json()) as SongList);
}

/** For the end of the video. Empty for music from the student's own phone. */
export function musicCredit(music: Music | undefined): string {
    return music?.artist
        ? `Music: “${music.name}” by ${music.artist}${music.license ? ` (${music.license})` : ''}`
        : '';
}

const wordsOf = (text: string): string[] =>
    text
        .normalize('NFD')
        .replace(/[\u0300-\u036f’']/g, '')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);

/** Every word has to be in it somewhere. Longer words may have one typo. */
export function findSongs(songs: Song[], search: string, mood = ''): Song[] {
    const wanted = wordsOf(search);
    return songs
        .filter(({ moods }) => !mood || moods.includes(mood))
        .map((song) => {
            const name = wordsOf(song.name);
            const others = wordsOf([...song.moods, ...song.instruments].join());
            const scores = wanted.map((word) =>
                Math.max(
                    0,
                    ...name.map((other) => closeness(word, other) * 1.5),
                    ...others.map((other) => closeness(word, other))
                )
            );
            return {
                song,
                isMatch: scores.every(Boolean),
                score: scores.reduce((sum, score) => sum + score, 0),
            };
        })
        .filter(({ isMatch }) => isMatch)
        .sort((a, b) => b.score - a.score)
        .map(({ song }) => song);
}

function closeness(word: string, other: string): number {
    if (other.startsWith(word)) return 3;
    if (word.length > 2 && other.includes(word)) return 2;
    // "Guitars" for "guitar".
    if (other.length > 3 && word.startsWith(other)) return 2;
    return word.length > 3 && hasOneTypo(word, other) ? 1 : 0;
}

/** Whether `other` begins with `word`, but for one letter wrong, missing, extra or swapped. */
function hasOneTypo(word: string, other: string): boolean {
    let i = 0;
    while (i < word.length && word[i] === other[i]) i++;
    // Somebody who gets the first letter wrong means another word.
    if (!i) return false;
    const goesOn = (from: number, otherFrom: number) =>
        other.slice(otherFrom).startsWith(word.slice(from));
    return (
        goesOn(i + 1, i + 1) ||
        goesOn(i + 1, i) ||
        goesOn(i, i + 1) ||
        (word[i] === other[i + 1] &&
            word[i + 1] === other[i] &&
            goesOn(i + 2, i + 2))
    );
}
