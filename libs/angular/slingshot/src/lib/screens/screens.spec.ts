import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Project, VideoClip } from '../model';
import {
    clipFromFile,
    loadProjects,
    openCamera,
    openMicrophone,
    record,
    voiceFromFile,
} from '../movie';
import { slingshotRoutes } from '../slingshot.routes';
import { blankProject, scenesFor } from '../state/project';

const missingSound = signal<string[]>([]);

jest.mock('../offline/register', () => ({
    registerSlingshotOffline: jest.fn(),
}));
jest.mock('../movie', () => ({
    canMakeVideo: () => true,
    clipFromFile: jest.fn(),
    deleteMedia: jest.fn().mockResolvedValue(undefined),
    drawFilmstrip: jest.fn().mockResolvedValue(undefined),
    isStorageLasting: jest.fn().mockResolvedValue(true),
    keepStorage: jest.fn().mockResolvedValue(true),
    loadMedia: jest.fn().mockResolvedValue(undefined),
    loadProjects: jest.fn(),
    openCamera: jest.fn(),
    openMicrophone: jest.fn(),
    record: jest.fn(),
    removeProject: jest.fn().mockResolvedValue(undefined),
    saveProject: jest.fn().mockResolvedValue(undefined),
    totalSeconds: () => 59,
    voiceFromFile: jest.fn(),
    Player: class {
        ready = Promise.resolve();
        missingSound = missingSound();
        play = jest.fn();
        stop = jest.fn();
        destroy = jest.fn();
    },
}));

const clip = (key: string): VideoClip => ({
    kind: 'video',
    key,
    duration: 9,
    start: 0,
    poster: '',
});

function filmed(changes: Partial<Project> = {}): Project {
    const scenes = scenesFor('fix', {}).map((scene, k) => ({
        ...scene,
        say: 'Words',
        clip: clip(`clip${k}`),
        voice: { key: `voice${k}`, duration: 3 },
    }));
    return {
        ...blankProject('a'),
        title: 'Mine',
        ideaId: 'own',
        layoutId: 'fix',
        scenes,
        ...changes,
    };
}

const settle = () => new Promise((done) => setTimeout(done, 20));

async function open(
    path: string,
    project = filmed()
): Promise<{ page: HTMLElement; update: () => Promise<void> }> {
    jest.mocked(loadProjects).mockResolvedValue([project]);
    TestBed.configureTestingModule({
        providers: [
            provideRouter([{ path: 'slingshot', children: slingshotRoutes }]),
        ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/slingshot/a/${path}`);
    const update = async () => {
        await settle();
        harness.detectChanges();
        await settle();
        harness.detectChanges();
    };
    await update();
    return { page: harness.fixture.nativeElement, update };
}

function press(page: HTMLElement, words: string): void {
    const button = Array.from(page.querySelectorAll('button')).find((b) =>
        b.textContent?.includes(words)
    );
    if (!button) throw new Error(`No button “${words}”`);
    button.click();
}

beforeEach(() => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: false });
    Element.prototype.scrollTo = jest.fn();
    missingSound.set([]);
    jest.mocked(record).mockReturnValue({
        done: Promise.resolve(new Blob(['x'])),
        wasInterrupted: true,
        stop: jest.fn(),
    });
    const stream = { getTracks: () => [] } as unknown as MediaStream;
    jest.mocked(openCamera).mockResolvedValue(stream);
    jest.mocked(openMicrophone).mockResolvedValue(stream);
});

it('shows both clips after a retake, and says it was cut short', async () => {
    jest.mocked(clipFromFile).mockResolvedValue(clip('new'));
    const { page, update } = await open('film/1/camera');
    page.querySelector<HTMLButtonElement>('.shutter')?.click();
    await update();
    expect(TestBed.inject(Router).url).toBe('/slingshot/a/film/1');
    expect(page.querySelectorAll('sol-movie-player')).toHaveLength(2);
    expect(page.textContent).toContain('stopped the new one early');
    press(page, 'Keep the old one');
    await update();
    expect(page.querySelectorAll('sol-movie-player')).toHaveLength(1);
    expect(page.textContent).toContain('Try a different clip');
});

it('shows both voices after a retake', async () => {
    jest.mocked(voiceFromFile).mockResolvedValue({ key: 'new', duration: 4 });
    const { page, update } = await open('voice/1');
    press(page, 'Do it again');
    // The countdown.
    await new Promise((done) => setTimeout(done, 2300));
    await update();
    expect(page.textContent).toContain('Which one?');
    press(page, 'Use the new one');
    await update();
    expect(page.textContent).toContain('Next scene');
});

it('warns when a scene gets shorter than its voice', async () => {
    const project = filmed();
    project.scenes[0].voice = { key: 'long', duration: 6 };
    const { page, update } = await open('film/1', project);
    page.querySelector<HTMLButtonElement>(
        '[aria-label="One second shorter"]'
    )?.click();
    await update();
    expect(page.querySelector('.toast')?.textContent).toContain(
        'Only the first 5 play'
    );
});

describe('finishing', () => {
    it('names scenes whose sound is gone, with a way to fix it', async () => {
        missingSound.set(['The fix']);
        const { page, update } = await open(
            'finish',
            filmed({ checks: { consent: true } })
        );
        expect(page.textContent).toContain('“The fix” lost its sound');
        expect(
            page.querySelector('a[href="/slingshot/a/voice/4"]')
        ).not.toBeNull();
        press(page, 'Make my video');
        await update();
        expect(page.querySelector('.toast')?.textContent).toContain(
            'First, fix the sound in “The fix”'
        );
    });

    it('mentions a scene with no voice without stopping anyone', async () => {
        const project = filmed();
        project.scenes[2].voice = undefined;
        const { page } = await open('finish', project);
        expect(page.textContent?.replace(/\s+/g, ' ')).toContain(
            'Scene 3, “Why it matters”, has no voice.'
        );
        expect(page.querySelector('.foot .go')?.textContent).toContain(
            'Make my video'
        );
    });

    it('says a video from an earlier visit was made before', async () => {
        const { page } = await open('finish', filmed({ isMade: true }));
        expect(page.textContent).toContain('You made this before');
        expect(page.querySelector('.foot .go')?.textContent).toContain(
            'Make it again'
        );
    });
});

it.each(['film/2', 'film/2/camera', 'voice/2', 'finish', 'plan/1'])(
    'goes home from %s when another tab deleted the video',
    async (path) => {
        const { page, update } = await open(path);
        jest.mocked(loadProjects).mockResolvedValue([]);
        document.dispatchEvent(new Event('visibilitychange'));
        await update();
        await update();
        expect(TestBed.inject(Router).url).toBe('/slingshot');
        expect(page.textContent).toContain('That video was deleted.');
    }
);
