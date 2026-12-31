import type { Song } from '../content/music';
import { MAX_SECONDS, type Music } from '../model';
import { closeVideo, readDuration, waitFor } from './elements';
import { UnreadableFileError } from './errors';
import { measureLoudness } from './loudness';
import { loadMusic, setSession, wakeSpeaker } from './sound';
import { saveMedia } from './storage';

/** About 25 seconds, which starts sooner than a whole song would. */
const SAMPLE_BYTES = 700_000;
const SAMPLE_SECONDS = 30;
const SAMPLE_LUFS = -18;
/** A whole video of music at the highest quality there is. */
const SONG_BYTES = 2_600_000;
const MOST_BYTES = 24_000_000;
const TIMEOUT_MS = 90_000;

/** A song from the list that didn't arrive. */
export class SongError extends Error {
    constructor(
        /** It was taken away, so trying again won't help. */
        readonly isGone: boolean
    ) {
        super('That song could not be reached.');
        this.name = 'SongError';
    }
}

/** The start of a song. The site learns neither who asks nor from which page. */
export async function fetchSong(
    { url }: Pick<Song, 'url'>,
    bytes: number,
    signal: AbortSignal
): Promise<Blob> {
    const waiting = new AbortController();
    const giveUp = () => waiting.abort();
    const timer = setTimeout(giveUp, TIMEOUT_MS);
    signal.addEventListener('abort', giveUp);
    try {
        const response = await fetch(url, {
            headers: { Range: `bytes=0-${bytes - 1}` },
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            signal: waiting.signal,
        });
        if (!response.ok) {
            throw new SongError([404, 410].includes(response.status));
        }
        const blob = await response.blob();
        // Without support for ranges, the whole song comes.
        return blob.slice(0, bytes, 'audio/mpeg');
    } catch (error) {
        signal.throwIfAborted();
        throw error instanceof SongError ? error : new SongError(false);
    } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', giveUp);
    }
}

/** Saves as much of a song as a video can use, so it works without a signal. */
export async function keepSong(
    song: Song,
    signal: AbortSignal
): Promise<Music> {
    // A little more than a video, or its last moment would start the song again.
    const needed = Math.min(MAX_SECONDS + 1, song.duration - 1);
    for (let bytes = SONG_BYTES; ; bytes *= 2) {
        const blob = await fetchSong(song, bytes, signal);
        const duration = await secondsIn(blob, needed);
        const isAll = blob.size < bytes || bytes * 2 > MOST_BYTES;
        if (duration < needed - 0.5 && !isAll) continue;
        if (!duration) throw new UnreadableFileError();
        signal.throwIfAborted();
        const { id: trackId, name, artist, license } = song;
        const key = await saveMedia(blob);
        return { trackId, key, name, artist, license, duration };
    }
}

/** How much can be heard, up to `needed`. */
async function secondsIn(blob: Blob, needed: number): Promise<number> {
    const end = await loadMusic(blob, needed - 2, 2);
    if (end) return Math.min(needed, end.begins + end.buffer.duration);
    const all = await loadMusic(blob, 0, needed);
    return all ? Math.min(needed, all.buffer.duration) : 0;
}

/** Music that the student made or may use, from their own phone. */
export async function keepMusicFile(file: File): Promise<Music> {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.src = URL.createObjectURL(file);
    audio.load();
    await waitFor(audio, ['loadedmetadata', 'error'], 8000);
    const duration = await readDuration(audio);
    closeVideo(audio);
    const sound = duration >= 1 && (await loadMusic(file, 0, 1, duration));
    if (!sound) throw new UnreadableFileError();
    const name = file.name.replace(/\.\w{1,5}$/, '').slice(0, 80);
    return { key: await saveMedia(file), name: name || 'My music', duration };
}

/**
 * Plays the start of a song. Call it right from a tap. `onChange` tells when it
 * is heard and when it is over, with the reason if it could not be played.
 */
export function playSample(
    load: (signal: AbortSignal) => Promise<Blob>,
    onChange: (state: 'playing' | 'over', problem?: unknown) => void
): () => void {
    const context = wakeSpeaker();
    const loading = new AbortController();
    let source: AudioBufferSourceNode | undefined;
    let isOver = false;
    const end = (problem?: unknown) => {
        if (isOver) return;
        isOver = true;
        loading.abort();
        source?.stop();
        source?.disconnect();
        document.removeEventListener('visibilitychange', endWhenHidden);
        setSession('auto');
        onChange('over', problem);
    };
    const endWhenHidden = () => document.hidden && end();
    document.addEventListener('visibilitychange', endWhenHidden);
    const start = async () => {
        const blob = await load(loading.signal);
        const sound = await loadMusic(blob, 0, SAMPLE_SECONDS);
        if (isOver) return;
        if (!sound) throw new UnreadableFileError();
        const { buffer } = sound;
        const { lufs } = measureLoudness(buffer.getChannelData(0));
        const gain = 10 ** (Math.min(12, SAMPLE_LUFS - lufs) / 20);
        const volume = context.createGain();
        const now = context.currentTime;
        const stop = now + buffer.duration;
        volume.gain.setValueAtTime(gain, now);
        volume.gain.setValueAtTime(gain, Math.max(now, stop - 1.5));
        volume.gain.linearRampToValueAtTime(0, stop);
        source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(volume).connect(context.destination);
        source.onended = () => end();
        source.start();
        onChange('playing');
    };
    start().catch(end);
    return () => end();
}

export const loadSample = (song: Song) => (signal: AbortSignal) =>
    fetchSong(song, SAMPLE_BYTES, signal);
