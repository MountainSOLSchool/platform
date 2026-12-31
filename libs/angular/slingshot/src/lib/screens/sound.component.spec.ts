import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Project } from '../model';
import { keepMusicFile, keepSong, loadProjects, SongError } from '../movie';
import { slingshotRoutes } from '../slingshot.routes';
import { blankProject, scenesFor } from '../state/project';

jest.mock('@sol/angular/firebase/adapter', () => ({
    FIRE_FUNCTIONS: 'functions',
}));
jest.mock('../offline/register', () => ({
    registerSlingshotOffline: jest.fn(),
}));
jest.mock('../movie', () => ({
    deleteMedia: jest.fn().mockResolvedValue(undefined),
    keepMusicFile: jest.fn(),
    keepSong: jest.fn(),
    loadProjects: jest.fn(),
    MUSIC_PLACE: 'Music',
    saveProject: jest.fn().mockResolvedValue(undefined),
    SongError: jest.requireActual('../movie/songs').SongError,
    soundKinds: jest.requireActual('../movie/mixing').soundKinds,
    totalSeconds: () => 59,
    Player: class {
        time = 0;
        ready = Promise.resolve();
        missingSound = [];
        setLevels = jest.fn();
        destroy = jest.fn();
    },
}));

const settle = () => new Promise((done) => setTimeout(done, 20));

async function open(changes: Partial<Project> = {}) {
    const scenes = scenesFor('fix', {}).map((scene) => ({
        ...scene,
        voice: { key: 'voice', duration: 3 },
    }));
    jest.mocked(loadProjects).mockResolvedValue([
        {
            ...blankProject('a'),
            title: 'Mine',
            ideaId: 'own',
            scenes,
            ...changes,
        },
    ]);
    TestBed.configureTestingModule({
        providers: [
            provideRouter([{ path: 'slingshot', children: slingshotRoutes }]),
        ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/slingshot/a/sound');
    const page: HTMLElement = harness.fixture.nativeElement;
    const update = async () => {
        for (let i = 0; i < 2; i++) {
            await settle();
            harness.detectChanges();
        }
    };
    const press = async (words: string) => {
        const button = Array.from(page.querySelectorAll('button')).find((b) =>
            b.textContent?.includes(words)
        );
        if (!button) throw new Error(`No button “${words}”`);
        button.click();
        await update();
    };
    await update();
    return { page, update, press };
}

beforeEach(() => {
    Element.prototype.scrollTo = jest.fn();
    globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
            artist: 'Pat',
            license: 'CC BY 4.0',
            base: 'https://songs.test/',
            tracks: ['River', 'Hills'].map((name) => ({
                id: name,
                name,
                moods: ['Calm'],
                instruments: ['Banjo'],
                duration: 90,
                path: `${name}.mp3`,
            })),
        }),
    });
});

it('has sliders only for what is heard, and a way back to automatic', async () => {
    const { page, update, press } = await open();
    const sliders = page.querySelectorAll<HTMLInputElement>('[type=range]');
    expect(sliders).toHaveLength(1);
    expect(sliders[0].getAttribute('aria-valuetext')).toBe('Automatic');
    sliders[0].value = '0.5';
    sliders[0].dispatchEvent(new Event('input'));
    await update();
    expect(sliders[0].getAttribute('aria-valuetext')).toBe('Quieter, 5 of 10');
    await press('Back to automatic');
    expect(sliders[0].value).toBe('1');
});

it('puts a song in the video, and takes it out again', async () => {
    jest.mocked(keepSong).mockResolvedValue({
        trackId: 'River',
        key: 'song',
        name: 'River',
        artist: 'Pat',
        duration: 61,
    });
    const { page, press } = await open();
    await press('Find a song');
    expect(page.querySelectorAll('li')).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(1);
    await press('Use');
    expect(page.textContent).toContain('by Pat');
    expect(page.querySelector('sol-song-finder')).toBeNull();
    await press('Find another song');
    expect(page.querySelectorAll('.is-chosen')).toHaveLength(1);
    await press('Remove');
    expect(page.textContent).toContain('No music');
});

it('still takes their own music when songs are out of reach', async () => {
    jest.mocked(keepSong).mockImplementation(async () => {
        throw new SongError(false);
    });
    jest.mocked(keepMusicFile).mockResolvedValue({
        key: 'mine',
        name: 'My banjo',
        duration: 40,
    });
    const { page, update, press } = await open();
    await press('Find a song');
    await press('Use');
    expect(page.querySelector('.toast')?.textContent).toContain(
        'couldn’t be reached'
    );
    const input = page.querySelector<HTMLInputElement>('[type=file]');
    if (!input) throw new Error('No way to choose a file');
    Object.defineProperty(input, 'files', { value: [new File([], 'a.mp3')] });
    input.dispatchEvent(new Event('change'));
    await update();
    expect(page.textContent).toContain('My banjo');
    expect(page.textContent).toContain('From your phone');
});
