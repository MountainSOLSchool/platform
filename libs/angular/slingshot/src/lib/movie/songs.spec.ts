import type { Song } from '../content/music';
import { fetchSong, keepSong, SongError } from './songs';
import { loadMusic } from './sound';
import { saveMedia } from './storage';

jest.mock('./sound', () => ({ loadMusic: jest.fn() }));
jest.mock('./storage', () => ({ saveMedia: jest.fn() }));

const song: Song = {
    id: 'river',
    name: 'River',
    artist: 'Pat',
    license: 'CC BY 4.0',
    moods: [],
    instruments: [],
    duration: 200,
    url: 'https://songs.test/river.mp3',
};
const request = jest.fn();
const signal = () => new AbortController().signal;
const answer = (size: number, status = 206) => ({
    ok: status < 300,
    status,
    blob: async () => new Blob([new Uint8Array(size)]),
});

beforeEach(() => {
    jest.resetAllMocks();
    globalThis.fetch = request;
    jest.mocked(saveMedia).mockResolvedValue('saved');
});

it('asks for the start only, without saying who or where from', async () => {
    request.mockResolvedValue(answer(100));
    await fetchSong(song, 100, signal());
    expect(request).toHaveBeenCalledWith(
        song.url,
        expect.objectContaining({
            headers: { Range: 'bytes=0-99' },
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
        })
    );
});

it('cuts a whole song down when that is what comes', async () => {
    request.mockResolvedValue(answer(500, 200));
    expect((await fetchSong(song, 100, signal())).size).toBe(100);
});

it('tells a song that is gone from one that is out of reach', async () => {
    request.mockResolvedValue(answer(0, 404));
    await expect(fetchSong(song, 9, signal())).rejects.toMatchObject({
        isGone: true,
    });
    request.mockRejectedValue(new TypeError('Failed to fetch'));
    const problem = await fetchSong(song, 9, signal()).catch((e) => e);
    expect(problem).toBeInstanceOf(SongError);
    expect(problem.isGone).toBe(false);
});

it('fetches more when the first part is too short for a video', async () => {
    const part = (duration: number, begins = 0) => ({
        begins,
        buffer: { duration } as AudioBuffer,
    });
    request.mockImplementation(async (_, { headers }) =>
        answer(Number(headers.Range.split('-')[1]) + 1)
    );
    jest.mocked(loadMusic)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(part(40))
        .mockResolvedValueOnce(part(2, 59));
    expect(await keepSong(song, signal())).toEqual({
        trackId: 'river',
        key: 'saved',
        name: 'River',
        artist: 'Pat',
        license: 'CC BY 4.0',
        duration: 61,
    });
    expect(request).toHaveBeenCalledTimes(2);
    expect(saveMedia).toHaveBeenCalledTimes(1);
});

it('saves nothing once they chose another song', async () => {
    const choosing = new AbortController();
    request.mockImplementation(async () => {
        choosing.abort();
        return answer(3);
    });
    await expect(keepSong(song, choosing.signal)).rejects.toThrow();
    expect(saveMedia).not.toHaveBeenCalled();
});
