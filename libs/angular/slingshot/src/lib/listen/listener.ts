import { inject, Injectable, signal } from '@angular/core';
import type { Project, Scene, SpokenWords } from '../model';
import { isLinedUp, speechOf } from '../movie/captions';
import { SlingshotStore } from '../state/slingshot-store';
import { DownloadError, forgetFiles, loadFiles } from './files';
import type { Answer, Request } from './messages';
import { soundToHear } from './sound-to-hear';

export type Fit = 'matched' | 'changed' | 'unmatched' | 'new';

export interface Work {
    step: 'download' | 'listen';
    /** 0 to 1. */
    done: number;
}

class DamagedError extends Error {}

const nameOf = ({ say }: Scene, key: string) => `${key} ${say.trim()}`;

/** Whether the captions follow the voice. Undefined with no words or no voice. */
export function fitOf(
    scene: Scene,
    unmatched: ReadonlySet<string>
): Fit | undefined {
    const speech = speechOf(scene);
    if (!speech || !scene.say.trim()) return undefined;
    if (isLinedUp(scene)) return 'matched';
    if (unmatched.has(nameOf(scene, speech.key))) return 'unmatched';
    return speech.spoken ? 'changed' : 'new';
}

/** Finds when the words of each scene are said, all on this phone. */
@Injectable()
export class Listener {
    private readonly store = inject(SlingshotStore);

    private readonly current = signal<Work | undefined>(undefined);
    private readonly misses = signal<ReadonlySet<string>>(new Set());
    private readonly trouble = signal('');
    private stopping?: AbortController;

    readonly work = this.current.asReadonly();
    /** Recordings in which the words weren't found. */
    readonly unmatched = this.misses.asReadonly();
    readonly problem = this.trouble.asReadonly();

    stop(): void {
        this.stopping?.abort();
    }

    async run(project: Project): Promise<void> {
        if (this.current()) return;
        const { signal } = (this.stopping = new AbortController());
        this.trouble.set('');
        this.current.set({ step: 'download', done: 0 });
        let helper: Helper | undefined;
        try {
            const files = await loadFiles(signal, (done) =>
                this.current.set({ step: 'download', done })
            );
            this.current.set({ step: 'listen', done: 0 });
            helper = await Helper.start(signal);
            await helper.open(files.model, files.runtime);
            await this.listenTo(project, helper, signal);
            if (!files.isKept) {
                this.trouble.set(
                    'There was no room on your phone to keep the download, so it will download again next time.'
                );
            }
        } catch (error) {
            if (!signal.aborted) this.trouble.set(await explain(error));
        } finally {
            helper?.close();
            this.current.set(undefined);
        }
    }

    private async listenTo(
        { id, scenes }: Project,
        helper: Helper,
        signal: AbortSignal
    ): Promise<void> {
        const waiting = scenes.filter((scene) => {
            const fit = fitOf(scene, this.misses());
            return fit && fit !== 'matched';
        });
        for (const [index, scene] of waiting.entries()) {
            const speech = speechOf(scene);
            if (!speech) continue;
            const spoken = await helper.listen(scene, (done) =>
                this.current.set({
                    step: 'listen',
                    done: (index + done) / waiting.length,
                })
            );
            signal.throwIfAborted();
            const { key } = speech;
            if (spoken && isLinedUp(withSpoken(scene, spoken))) {
                this.store.setSpoken(id, key, spoken);
            } else {
                this.misses.update(
                    (misses) => new Set([...misses, nameOf(scene, key)])
                );
            }
        }
    }
}

function withSpoken(scene: Scene, spoken: SpokenWords): Scene {
    const { clip, voice, live } = scene;
    return live && clip?.kind === 'video'
        ? { ...scene, clip: { ...clip, spoken } }
        : { ...scene, voice: voice && { ...voice, spoken } };
}

async function explain(error: unknown): Promise<string> {
    if (error instanceof DownloadError) {
        return navigator.onLine
            ? 'The download stopped. Check your connection and try again.'
            : 'You’re offline. Connect to the internet to download this once. After that it works without a connection.';
    }
    if (error instanceof DamagedError) {
        await forgetFiles();
        return 'The download was damaged. Please try again.';
    }
    return 'Your phone couldn’t do this. Close other apps and tabs and try again. Your captions stay as they were.';
}

/** The worker, which closes for good when it's done, to free its memory. */
class Helper {
    private constructor(
        private readonly worker: Worker,
        private readonly signal: AbortSignal
    ) {}

    static async start(signal: AbortSignal): Promise<Helper> {
        const { startWorker } = await import('./start-worker');
        signal.throwIfAborted();
        return new Helper(await startWorker(), signal);
    }

    async open(model: Blob, runtime: Blob): Promise<void> {
        await this.ask({ type: 'open', model, runtime });
    }

    async listen(
        scene: Scene,
        onProgress: (done: number) => void
    ): Promise<SpokenWords | undefined> {
        const speech = speechOf(scene);
        const sound = speech && (await soundToHear(speech, scene.seconds));
        if (!sound) return undefined;
        const { samples, begins } = sound;
        const start = speech.start - begins;
        // A voice is all theirs. A clip can have more in it than the scene.
        const end = scene.live ? start + scene.seconds : Infinity;
        const answer = await this.ask(
            {
                type: 'listen',
                samples,
                say: scene.say.trim(),
                used: { start, end },
            },
            [samples.buffer],
            onProgress
        );
        const spoken = answer.type === 'heard' ? answer.spoken : undefined;
        return (
            spoken && {
                ...spoken,
                times: spoken.times.map(([from, to]) => [
                    from + begins,
                    to + begins,
                ]),
            }
        );
    }

    close(): void {
        this.worker.terminate();
    }

    private ask(
        request: Request,
        transfer: Transferable[] = [],
        onProgress?: (done: number) => void
    ): Promise<Answer> {
        const { worker, signal } = this;
        const over = new AbortController();
        return new Promise<Answer>((resolve, reject) => {
            const options = { signal: over.signal };
            const onAnswer = ({ data }: MessageEvent<Answer>) => {
                if (data.type === 'progress') onProgress?.(data.done);
                else if (data.type !== 'failed') resolve(data);
                else reject(data.isDamaged ? new DamagedError() : new Error());
            };
            const onAbort = () => reject(signal.reason);
            worker.addEventListener('message', onAnswer, options);
            worker.addEventListener('error', reject, options);
            signal.addEventListener('abort', onAbort, options);
            if (signal.aborted) onAbort();
            worker.postMessage(request, transfer);
        }).finally(() => over.abort());
    }
}
