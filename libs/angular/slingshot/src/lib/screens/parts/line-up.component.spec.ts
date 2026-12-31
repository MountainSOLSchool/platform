import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import * as files from '../../listen/files';
import type { Answer, Request } from '../../listen/messages';
import type { Project, SpokenWords } from '../../model';
import { testClip, testProject } from '../../movie/testing';
import { SlingshotStore } from '../../state/slingshot-store';
import { LineUpComponent } from './line-up.component';

jest.mock('../../listen/files', () => ({
    ...jest.requireActual('../../listen/files'),
    isDownloaded: jest.fn(async () => false),
    loadFiles: jest.fn(async () => ({ isKept: true })),
}));
jest.mock('../../listen/sound-to-hear', () => ({
    soundToHear: async () => ({ samples: new Float32Array(9), begins: 0.5 }),
}));
const workers: FakeWorker[] = [];
jest.mock('../../listen/start-worker', () => ({
    startWorker: async () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
    },
}));

/** Hears every script, except those about giraffes. */
class FakeWorker extends EventTarget {
    static isSlow = false;
    asked: string[] = [];
    isClosed = false;

    postMessage(request: Request): void {
        if (request.type === 'open') {
            this.answer({ type: 'open' });
            return;
        }
        const { say: text } = request;
        this.asked.push(text);
        if (FakeWorker.isSlow) return;
        const spoken: SpokenWords = {
            text,
            times: text.split(' ').map((_, i) => [i, i + 1]),
        };
        this.answer({
            type: 'heard',
            spoken: text.includes('giraffe') ? undefined : spoken,
        });
    }

    terminate(): void {
        this.isClosed = true;
    }

    private answer(data: Answer): void {
        queueMicrotask(() =>
            this.dispatchEvent(new MessageEvent('message', { data }))
        );
    }
}

const project = signal<Project>(testProject([]));

function show(first: Project): ComponentFixture<LineUpComponent> {
    project.set(first);
    const store: Partial<SlingshotStore> = {
        setSpoken: (_, key, spoken) =>
            project.update((before) => ({
                ...before,
                scenes: before.scenes.map((scene) => {
                    const { voice, clip } = scene;
                    if (voice?.key === key) {
                        return { ...scene, voice: { ...voice, spoken } };
                    }
                    return clip?.kind === 'video' && clip.key === key
                        ? { ...scene, clip: { ...clip, spoken } }
                        : scene;
                }),
            })),
    };
    TestBed.configureTestingModule({
        providers: [{ provide: SlingshotStore, useValue: store }],
    });
    const fixture = TestBed.createComponent(LineUpComponent);
    update(fixture);
    return fixture;
}

function update(fixture: ComponentFixture<LineUpComponent>): void {
    fixture.componentRef.setInput('project', project());
    fixture.detectChanges();
}

const textOf = ({ nativeElement }: ComponentFixture<unknown>): string =>
    (nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

async function press(fixture: ComponentFixture<LineUpComponent>) {
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    update(fixture);
}

const voice = (key: string) => ({ key, duration: 5 });

beforeEach(() => {
    workers.length = 0;
    FakeWorker.isSlow = false;
    jest.clearAllMocks();
});

it('stays away while there is nothing to match', () => {
    const fixture = show(
        testProject([{ say: 'Words' }, { voice: voice('a') }])
    );
    expect(textOf(fixture)).toBe('');
});

it('downloads nothing until asked, and says how much it is', async () => {
    const fixture = show(testProject([{ say: 'Mud', voice: voice('a') }]));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Downloads 15 MB once');
    expect(files.loadFiles).not.toHaveBeenCalled();
});

it('matches voices and clips, and closes the worker', async () => {
    const fixture = show(
        testProject([
            { say: ' Mud covers eggs. ', voice: voice('a') },
            { say: 'We can help.', live: true, clip: testClip({ key: 'b' }) },
        ])
    );
    await press(fixture);
    expect(textOf(fixture)).toContain('Every caption follows your voice.');
    expect(workers[0].isClosed).toBe(true);
    // Counted from the start of the recording, not of the part that was sent.
    expect(project().scenes[0].voice?.spoken).toEqual({
        text: 'Mud covers eggs.',
        times: [
            [0.5, 1.5],
            [1.5, 2.5],
            [2.5, 3.5],
        ],
    });
});

it('says which scene could not be matched', async () => {
    const fixture = show(
        testProject([
            { name: 'Opening', say: 'A giraffe', voice: voice('a') },
            { name: 'Ending', say: 'We can help.', voice: voice('b') },
        ])
    );
    await press(fixture);
    expect(textOf(fixture)).toContain('1 of 2 scenes follow your voice');
    expect(textOf(fixture)).toContain('Opening Couldn’t match, spread evenly');
    expect(textOf(fixture)).toContain('Try again');
});

it('listens again only to what changed', async () => {
    const fixture = show(
        testProject([
            { name: 'Opening', say: 'Mud covers eggs.', voice: voice('a') },
            { name: 'Ending', say: 'We can help.', voice: voice('b') },
        ])
    );
    await press(fixture);
    project.update((before) => ({
        ...before,
        scenes: before.scenes.map((scene, i) =>
            i ? { ...scene, say: 'We can all help.' } : scene
        ),
    }));
    update(fixture);
    expect(textOf(fixture)).toContain('Ending Changed since it was matched');
    await press(fixture);
    expect(workers[1].asked).toEqual(['We can all help.']);
});

it.each(['Cancel', 'leaving the screen'])('stops with %s', async (how) => {
    FakeWorker.isSlow = true;
    const fixture = show(testProject([{ say: 'Mud', voice: voice('a') }]));
    await press(fixture);
    expect(textOf(fixture)).toContain('Listening to your voice');
    if (how === 'Cancel') await press(fixture);
    else fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(workers[0].isClosed).toBe(true);
    expect(project().scenes[0].voice?.spoken).toBeUndefined();
});

it('says why the download did not work', async () => {
    jest.mocked(files.loadFiles).mockImplementationOnce(async () => {
        throw new files.DownloadError();
    });
    const fixture = show(testProject([{ say: 'Mud', voice: voice('a') }]));
    await press(fixture);
    expect(textOf(fixture)).toContain('Check your connection and try again');
});
