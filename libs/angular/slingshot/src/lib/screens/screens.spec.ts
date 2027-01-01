import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ideaOf, IDEAS } from '../content/ideas';
import type { Project, Scene, VideoClip } from '../model';
import {
    clipFromFile,
    loadImage,
    loadProjects,
    openCamera,
    openMicrophone,
    record,
    saveProject,
    voiceFromFile,
} from '../movie';
import { FIRE_FUNCTIONS } from '@sol/angular/firebase/adapter';
import { hasSoundTrack } from './parts/sound-track';
import { FOOTAGE } from '../content/footage';
import { slingshotRoutes } from '../slingshot.routes';
import { blankProject, scenesFor } from '../state/project';

const missingSound = signal<string[]>([]);

const register = jest.fn();

jest.mock('@sol/angular/firebase/adapter', () => ({
    FIRE_FUNCTIONS: 'functions',
}));
jest.mock('../offline/register', () => ({
    registerSlingshotOffline: jest.fn(),
}));
jest.mock('./parts/sound-track', () => ({ hasSoundTrack: jest.fn() }));
jest.mock('../movie', () => ({
    canMakeVideo: () => true,
    clipFromFile: jest.fn(),
    deleteMedia: jest.fn().mockResolvedValue(undefined),
    drawFilmstrip: jest.fn().mockResolvedValue(undefined),
    isStorageLasting: jest.fn().mockResolvedValue(true),
    keepStorage: jest.fn().mockResolvedValue(true),
    loadImage: jest.fn(),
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
        time = 0;
        seek = jest.fn();
        restyle = jest.fn();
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
            {
                provide: FIRE_FUNCTIONS,
                useValue: { httpsCallable: () => register },
            },
        ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
        path.startsWith('/') ? path : `/slingshot/a/${path}`
    );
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
    sessionStorage.clear();
    jest.mocked(hasSoundTrack).mockResolvedValue(true);
    register.mockReset();
    Element.prototype.scrollIntoView = jest.fn();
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
    expect(page.textContent).toContain('new recording stopped early');
    press(page, 'Keep the old one');
    await update();
    expect(page.querySelectorAll('sol-movie-player')).toHaveLength(1);
    expect(page.textContent).toContain('Choose a different clip');
});

it('shows both voices after a retake', async () => {
    jest.mocked(voiceFromFile).mockResolvedValue({ key: 'new', duration: 4 });
    const { page, update } = await open('voice/1');
    press(page, 'Record again');
    // The countdown.
    await new Promise((done) => setTimeout(done, 2300));
    await update();
    expect(page.textContent).toContain('Which recording do you want to keep?');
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
        'only the first 5 seconds'
    );
});

describe('finishing', () => {
    it('names scenes whose sound is gone, with a way to fix it', async () => {
        missingSound.set(['Your idea']);
        const { page, update } = await open(
            'finish',
            filmed({ checks: { consent: true } })
        );
        expect(page.textContent).toContain(
            'The sound is missing in “Your idea”'
        );
        expect(
            page.querySelector('a[href="/slingshot/a/voice/4"]')
        ).not.toBeNull();
        press(page, 'Finish my video');
        await update();
        expect(page.querySelector('.toast')?.textContent).toContain(
            'First, fix the missing sound in “Your idea”'
        );
    });

    it('mentions a scene with no voice without stopping anyone', async () => {
        const project = filmed();
        project.scenes[2].voice = undefined;
        const { page } = await open('finish', project);
        expect(page.textContent?.replace(/\s+/g, ' ')).toContain(
            'Scene 3, “Why it matters”, has no voice recording.'
        );
        expect(page.querySelector('.foot .go')?.textContent).toContain(
            'Finish my video'
        );
    });

    it('says a video from an earlier visit was made before', async () => {
        const { page } = await open('finish', filmed({ isMade: true }));
        expect(page.textContent).toContain('You finished this video earlier');
        expect(page.querySelector('.foot .go')?.textContent).toContain(
            'Make it again'
        );
    });
});

describe('a new clip', () => {
    const withNew = (changes: Partial<VideoClip> = {}) => {
        const project = filmed();
        project.scenes[0].clip = {
            ...clip('new'),
            needsReview: true,
            ...changes,
        };
        return project;
    };
    const saved = () =>
        jest.mocked(saveProject).mock.lastCall?.[0].scenes[0] as Scene;
    const title = (page: HTMLElement) => page.querySelector('h1')?.textContent;
    const pick = (page: HTMLElement, choice: number) =>
        page
            .querySelectorAll<HTMLInputElement>('input[type=radio]')
            [choice].click();

    it('has its part and its sound chosen before the next scene', async () => {
        const { page, update } = await open('film/1', withNew());
        expect(title(page)).toContain('Choose the part to use');
        press(page, 'Next');
        await update();
        expect(title(page)).toContain('What should people hear?');
        expect(page.querySelector('input:checked')).toBeNull();
        const go = page.querySelector<HTMLButtonElement>('.go');
        expect(go?.disabled).toBe(true);
        pick(page, 2);
        await update();
        press(page, 'Use this clip');
        await update();
        expect(TestBed.inject(Router).url).toBe('/slingshot/a/film');
        expect(saved()).toMatchObject({
            live: false,
            isClipMuted: true,
            voice: { key: 'voice0' },
            clip: { needsReview: false },
        });
    });

    it('goes on with the sound when they come back', async () => {
        const { page, update } = await open('film/1', withNew());
        press(page, 'Next');
        await update();
        const router = TestBed.inject(Router);
        await router.navigateByUrl('/slingshot/a/film');
        await update();
        expect(page.textContent).toContain(
            'Still to do: choose what people hear'
        );
        page.querySelector<HTMLAnchorElement>('.foot .go')?.click();
        await update();
        expect(router.url).toBe('/slingshot/a/film/1');
        expect(title(page)).toContain('What should people hear?');
    });

    it('skips the part when it is as long as the scene', async () => {
        const { page } = await open('film/1', withNew({ duration: 6 }));
        expect(title(page)).toContain('What should people hear?');
    });

    it('can make the scene as short as the clip', async () => {
        const { page, update } = await open('film/1', withNew({ duration: 4 }));
        expect(title(page)).toContain('Your clip is shorter');
        press(page, 'Make the scene 4 seconds');
        await update();
        expect(title(page)).toContain('Your whole clip is used');
        expect(saved().seconds).toBe(4);
    });

    it('asks nothing about sound it doesn’t have', async () => {
        jest.mocked(hasSoundTrack).mockResolvedValue(false);
        const project = withNew({ duration: 6 });
        project.scenes[0].live = true;
        const { page, update } = await open('film/1', project);
        expect(title(page)).toContain('This clip has no sound');
        expect(page.querySelector('input[type=radio]')).toBeNull();
        press(page, 'Use this clip');
        await update();
        expect(saved().live).toBe(false);
    });
});

describe('Mountain SOL photos', () => {
    const LIST = '/slingshot/a/film/1/footage';
    const count = (page: HTMLElement) =>
        page.querySelectorAll('.picture').length;
    const unfilmed = () => {
        const project = filmed();
        project.scenes[0].clip = undefined;
        return project;
    };

    it('are shown by group, and the group is kept', async () => {
        const { page, update } = await open(LIST);
        expect(count(page)).toBe(FOOTAGE.length);
        press(page, 'Animals');
        await update();
        const animals = FOOTAGE.filter(({ group }) => group === 'animals');
        expect(count(page)).toBe(animals.length);
        const router = TestBed.inject(Router);
        await router.navigateByUrl('/slingshot/a/film/1');
        await router.navigateByUrl(LIST);
        await update();
        expect(count(page)).toBe(animals.length);
    });

    it('are used once they have been opened in full', async () => {
        jest.mocked(loadImage).mockResolvedValue(new Image());
        const { page, update } = await open(LIST, unfilmed());
        press(page, 'A river below');
        await update();
        expect(TestBed.inject(Router).url).toBe('/slingshot/a/film/1');
        expect(
            jest.mocked(saveProject).mock.lastCall?.[0].scenes[0].clip
        ).toMatchObject({ src: '/assets/slingshot/footage/river.webp' });
    });

    it('are not used when they can’t be opened', async () => {
        jest.mocked(loadImage).mockResolvedValue(undefined);
        const { page, update } = await open(LIST, unfilmed());
        press(page, 'A river below');
        await update();
        expect(TestBed.inject(Router).url).toBe(LIST);
        expect(page.querySelector('.toast')?.textContent).toContain(
            'That photo couldn’t be opened'
        );
    });
});

it('changes the sound of a finished clip, and keeps the voice', async () => {
    const { page, update } = await open('film/1');
    // Done goes back in the browser's history.
    TestBed.inject(Router).setUpLocationChangeListener();
    expect(page.textContent).toContain('Its background sound');
    page.querySelector<HTMLButtonElement>(
        '[aria-label="Change what people hear"]'
    )?.click();
    await update();
    expect(page.textContent).toContain(
        'Your voice recording is kept but not heard'
    );
    page.querySelector<HTMLInputElement>('input[type=radio]')?.click();
    await update();
    press(page, 'Done');
    await update();
    expect(TestBed.inject(Router).url).toBe('/slingshot/a/film/1');
    expect(page.textContent).toContain('Talking in the clip');
    expect(jest.mocked(saveProject).mock.lastCall?.[0].scenes[0]).toMatchObject(
        { live: true, voice: { key: 'voice0' } }
    );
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

describe('reading topics before starting a video', () => {
    it('starts one with the topic they choose', async () => {
        const { page, update } = await open('/slingshot/topics/bats');
        press(page, 'Make a video about this');
        await settle();
        expect(TestBed.inject(Router).url).toMatch(/^\/slingshot\/\w+\/begin$/);
        await update();
        expect(page.textContent).toContain('Find it where you live');
        expect(page.textContent).toContain(ideaOf('bats')?.look[0]);
        page.querySelector<HTMLElement>('.foot a.go')?.click();
        await settle();
        expect(TestBed.inject(Router).url).toMatch(/\/plan\/1$/);
    });

    it('gets someone with their own topic started too', async () => {
        const { page, update } = await open('/slingshot/topics');
        press(page, 'I have my own topic');
        await settle();
        expect(TestBed.inject(Router).url).toMatch(/\/begin$/);
        await update();
        expect(page.textContent).toContain('Who or what does it affect?');
    });

    it('starts one right from a card', async () => {
        const { page, update } = await open('/slingshot/topics');
        press(page, 'Make a video about this');
        await settle();
        expect(TestBed.inject(Router).url).toMatch(/\/begin$/);
        await update();
        expect(page.textContent).toContain(IDEAS[0].name);
    });

    it('shows all of them small, and one area when asked', async () => {
        const { page, update } = await open('/slingshot/topics');
        press(page, 'See all');
        await update();
        expect(page.querySelectorAll('.grid a')).toHaveLength(IDEAS.length);
        press(page, 'Clean the Air');
        await update();
        expect(page.querySelectorAll('.grid a')).toHaveLength(
            IDEAS.filter(({ topic }) => topic === 'air').length
        );
        press(page, 'One at a time');
        await update();
        expect(page.querySelector('.deck')).not.toBeNull();
    });

    it('goes back to the topics from a wrong address', async () => {
        await open('/slingshot/topics/nope');
        expect(TestBed.inject(Router).url).toBe('/slingshot/topics');
    });
});

describe('registering a class or group', () => {
    const fill = (page: HTMLElement) => {
        const answers = {
            name: 'Pat Teacher',
            email: 'pat@school.test',
            phone: '304-555-0100',
            organization: 'A school',
            address: '1 School Road',
        };
        for (const [id, value] of Object.entries(answers)) {
            const input = page.querySelector<HTMLInputElement>(`#${id}`);
            if (!input) throw new Error(`No ${id}`);
            input.value = value;
            input.dispatchEvent(new Event('input'));
        }
        return { ...answers, questions: '', videos: '' };
    };

    it('says what is missing and sends nothing', async () => {
        const { page, update } = await open('/slingshot/group');
        press(page, 'Register');
        await update();
        expect(page.textContent).toContain('Enter your first and last name');
        expect(register).not.toHaveBeenCalled();
    });

    it('sends every answer once', async () => {
        register.mockResolvedValue({ data: { wasSent: true } });
        const { page, update } = await open('/slingshot/group');
        const answers = fill(page);
        press(page, 'Register');
        await update();
        expect(register.mock.calls).toEqual([[answers]]);
        expect(page.textContent).toContain('Your group is registered');
    });

    it('never says it was sent when it was not', async () => {
        register.mockResolvedValue({ data: { wasSent: false } });
        const { page, update } = await open('/slingshot/group');
        fill(page);
        press(page, 'Register');
        await update();
        expect(page.textContent).toContain('nothing was sent');
    });

    it('keeps the answers and offers another way when it fails', async () => {
        register.mockImplementation(async () => {
            throw new Error('functions/internal');
        });
        const { page, update } = await open('/slingshot/group');
        fill(page);
        press(page, 'Register');
        await update();
        expect(page.textContent).toContain('wasn’t sent');
        expect(page.querySelector<HTMLInputElement>('#name')?.value).toBe(
            'Pat Teacher'
        );
        expect(page.querySelector('[href*="docs.google.com"]')).toBeTruthy();
    });
});
