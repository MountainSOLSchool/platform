import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { findSongs, MOODS, musicCredit, type SongList, songsOf } from './music';

const songs = songsOf({
    artist: 'Pat',
    license: 'CC BY 4.0',
    base: 'https://songs.test/',
    tracks: [
        {
            id: 'river',
            name: 'Río Song #2',
            moods: ['Calm'],
            instruments: ['Guitar', 'Flute'],
            duration: 90,
            path: 'An Album/01 - Río #2?.mp3',
        },
        {
            id: 'drums',
            name: 'Guitarless Drums',
            moods: ['Energetic'],
            instruments: ['Percussion'],
            duration: 90,
            path: 'b.mp3',
        },
    ],
});
const found = (search: string, mood?: string) =>
    findSongs(songs, search, mood).map(({ id }) => id);

it('makes an address that keeps odd names whole', () => {
    expect(songs[0].url).toBe(
        'https://songs.test/An%20Album/01%20-%20R%C3%ADo%20%232%3F.mp3'
    );
});

describe('findSongs', () => {
    it('finds names, moods and instruments, however they are typed', () => {
        expect(found('rio')).toEqual(['river']);
        expect(found('CALM flute')).toEqual(['river']);
        expect(found('percusion')).toEqual(['drums']);
        expect(found('flutes')).toEqual(['river']);
    });

    it('puts names first', () => {
        expect(found('guitar')).toEqual(['drums', 'river']);
    });

    it('needs every word, and the mood', () => {
        expect(found('calm drums')).toEqual([]);
        expect(found('guitar', 'Calm')).toEqual(['river']);
        expect(found('xylophone')).toEqual([]);
    });

    it('shows all without a search', () => {
        expect(found('')).toHaveLength(2);
    });
});

it('credits a listed song and not their own file', () => {
    const music = { name: 'River', duration: 60 };
    expect(musicCredit({ ...music, artist: 'Pat', license: 'CC BY 4.0' })).toBe(
        'Music: “River” by Pat (CC BY 4.0)'
    );
    expect(musicCredit(music)).toBe('');
    expect(musicCredit(undefined)).toBe('');
});

it('has a list the search can use', () => {
    const file = resolve(__dirname, '../../assets/music.json');
    const real = songsOf(JSON.parse(readFileSync(file, 'utf8')) as SongList);
    expect(real.length).toBeGreaterThan(100);
    expect(new Set(real.map(({ id }) => id)).size).toBe(real.length);
    for (const mood of MOODS) {
        expect(findSongs(real, '', mood).length).toBeGreaterThan(5);
    }
    expect(findSongs(real, 'piano').length).toBeGreaterThan(20);
});
