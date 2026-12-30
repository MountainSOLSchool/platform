import type { Clip, Project } from '../model';
import { drawFrame, loadDrawingParts, type Picture } from './draw';
import {
    closeVideo,
    loadImage,
    loadImageBlob,
    openVideo,
    seek,
} from './elements';
import { planSound } from './mixing';
import { renderSound, setSession, wakeSpeaker } from './sound';
import { loadMedia } from './storage';
import { sceneAt, sceneStart, totalSeconds } from './time';

const WIDTH = 540;
const HEIGHT = 960;

export interface PlayerOptions {
    from?: number;
    to?: number;
    isSilent?: boolean;
}

/** Plays a project, or a part of it, on a canvas. */
export class Player {
    readonly ready: Promise<void>;
    /**
     * Names of the scenes whose voice, or whose talking in the clip, cannot be
     * heard. Known once `ready` is done.
     */
    missingSound: string[] = [];
    isPlaying = false;
    isSilent: boolean;
    /** Called when the playing ends by itself, also when the page is hidden. */
    onEnd?: () => void;
    onTime?: (t: number) => void;

    private project: Project;
    private readonly context: CanvasRenderingContext2D | null;
    private readonly from: number;
    private readonly to: number;
    private t: number;
    /** Clips open now: the scene on screen and the next one. */
    private readonly clips = new Map<number, Promise<Picture | undefined>>();
    private readonly pictures = new Map<number, Picture>();
    private card: HTMLImageElement | undefined;
    private speaker: AudioBufferSourceNode | undefined;
    private sound: { plan: string; buffer: AudioBuffer } | undefined;
    private trimming: { index: number; start: number } | undefined;
    private isSeeking = false;
    private isDestroyed = false;
    /** Done before `ready`, which also waits for the sound. */
    private readonly shown: Promise<void>;
    private readonly loading = new AbortController();
    /** Changes with every play and stop, so slow loading knows it is too late. */
    private turn = 0;
    private lastFollow = 0;

    constructor(
        project: Project,
        canvas: HTMLCanvasElement,
        { from = 0, to, isSilent = false }: PlayerOptions = {}
    ) {
        this.project = { ...project, scenes: [...project.scenes] };
        this.from = from;
        this.to = Math.min(to ?? Infinity, totalSeconds(project));
        this.t = from;
        this.isSilent = isSilent;
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        this.context = canvas.getContext('2d');
        document.addEventListener('visibilitychange', this.stopWhenHidden);
        this.shown = this.showFirst();
        this.ready = this.shown.then(async () => {
            await this.loadSound();
        });
    }

    async play(): Promise<void> {
        if (this.isPlaying || this.isDestroyed) {
            return;
        }
        this.isPlaying = true;
        const turn = ++this.turn;
        const audio = this.isSilent ? undefined : wakeSpeaker();
        await (audio ? this.ready : this.shown);
        await this.open(sceneAt(this.project, this.t).index);
        const buffer = audio && (await this.loadSound());
        if (turn !== this.turn) {
            return;
        }
        if (audio && buffer) {
            this.speaker = audio.createBufferSource();
            this.speaker.buffer = buffer;
            this.speaker.connect(audio.destination);
            this.speaker.start(0, this.t - this.from);
        }
        this.run(turn, performance.now() - this.t * 1000);
    }

    stop(): void {
        this.turn++;
        this.isPlaying = false;
        if (this.speaker) {
            this.speaker.stop();
            this.speaker.disconnect();
            this.speaker = undefined;
        }
        this.pictures.forEach(pause);
        setSession('auto');
    }

    destroy(): void {
        this.stop();
        this.isDestroyed = true;
        this.loading.abort();
        document.removeEventListener('visibilitychange', this.stopWhenHidden);
        this.keepOnly([]);
        this.sound = undefined;
    }

    /** Shows a clip from another start while it is being trimmed. */
    showStart(sceneIndex: number, start: number): void {
        const scene = this.project.scenes[sceneIndex];
        if (this.isDestroyed || scene?.clip?.kind !== 'video') {
            return;
        }
        if (this.isPlaying) {
            this.stop();
        }
        this.project.scenes[sceneIndex] = {
            ...scene,
            clip: { ...scene.clip, start },
        };
        this.t = sceneStart(this.project, sceneIndex);
        this.trimming = { index: sceneIndex, start };
        if (!this.isSeeking) {
            void this.followTrimming();
        }
    }

    /** Skips the positions a finger passed while the last one was loading. */
    private async followTrimming(): Promise<void> {
        this.isSeeking = true;
        while (this.trimming && !this.isPlaying) {
            const { index, start } = this.trimming;
            this.trimming = undefined;
            const picture = await this.open(index);
            if (picture instanceof HTMLVideoElement) {
                await seek(picture, start);
            }
            this.paint();
        }
        this.trimming = undefined;
        this.isSeeking = false;
    }

    private async showFirst(): Promise<void> {
        const [card] = await Promise.all([
            loadDrawingParts(),
            this.open(sceneAt(this.project, this.t).index),
        ]);
        this.card = card;
        this.paint();
    }

    private async loadSound(): Promise<AudioBuffer | undefined> {
        const parts = planSound(this.project, this.from, this.to);
        const plan = JSON.stringify(parts);
        if (this.sound?.plan !== plan) {
            try {
                const { buffer, missing } = await renderSound(
                    parts,
                    this.to - this.from,
                    this.loading.signal
                );
                this.sound = { plan, buffer };
                this.missingSound = missing.map(({ sceneName }) => sceneName);
            } catch {
                this.missingSound = parts
                    .filter(({ isNeeded }) => isNeeded)
                    .map(({ sceneName }) => sceneName);
                return undefined;
            }
        }
        return this.sound?.buffer;
    }

    private run(turn: number, startedAt: number): void {
        let current: number | undefined;
        const tick = () => {
            if (turn !== this.turn) {
                return;
            }
            this.t = Math.max(
                this.from,
                (performance.now() - startedAt) / 1000
            );
            if (this.t >= this.to) {
                void this.rewind();
                return;
            }
            const { index, localTime } = sceneAt(this.project, this.t);
            if (index !== current) {
                current = index;
                this.pictures.forEach(pause);
                void this.open(index);
            }
            this.follow(index, localTime);
            // Until a clip is there, the last picture stays.
            if (!this.project.scenes[index]?.clip || this.pictures.has(index)) {
                this.paint();
            }
            this.onTime?.(this.t);
            requestAnimationFrame(tick);
        };
        tick();
    }

    private async rewind(): Promise<void> {
        this.stop();
        this.t = this.from;
        const { index } = sceneAt(this.project, this.t);
        const turn = this.turn;
        this.onEnd?.();
        const picture = await this.open(index);
        const clip = this.project.scenes[index]?.clip;
        if (picture instanceof HTMLVideoElement && clip?.kind === 'video') {
            await seek(picture, clip.start);
        }
        if (turn === this.turn) {
            this.paint();
        }
    }

    /** Keeps a clip in step with the sound. */
    private follow(index: number, localTime: number): void {
        const clip = this.project.scenes[index]?.clip;
        const video = this.pictures.get(index);
        if (
            clip?.kind !== 'video' ||
            !(video instanceof HTMLVideoElement) ||
            video.seeking
        ) {
            return;
        }
        const wanted = clip.start + localTime;
        if (wanted >= video.duration - 0.05) {
            return;
        }
        const now = performance.now();
        const isOff = Math.abs(video.currentTime - wanted) > 0.25;
        if (video.paused) {
            if (isOff) {
                video.currentTime = wanted;
            }
            // In low power mode iPhones refuse to play, so this shows stills.
            video.play().catch(() => undefined);
        } else if (isOff && now - this.lastFollow > 1000) {
            this.lastFollow = now;
            video.currentTime = wanted;
        }
    }

    private paint(): void {
        if (!this.context || this.isDestroyed) {
            return;
        }
        const t = Math.min(this.t, totalSeconds(this.project) - 0.01);
        const { index } = sceneAt(this.project, t);
        drawFrame(
            this.context,
            this.project,
            t,
            this.pictures.get(index),
            this.card
        );
    }

    /** Opens a scene's clip and the next one, and closes the others. */
    private open(index: number): Promise<Picture | undefined> {
        const wanted = [index, index + 1].filter(
            (i) =>
                this.project.scenes[i] && sceneStart(this.project, i) < this.to
        );
        this.keepOnly(wanted);
        for (const i of wanted) {
            const clip = this.project.scenes[i].clip;
            if (clip && !this.clips.has(i)) {
                this.clips.set(i, this.openClip(i, clip));
            }
        }
        return this.clips.get(index) ?? Promise.resolve(undefined);
    }

    private async openClip(
        index: number,
        clip: Clip
    ): Promise<Picture | undefined> {
        const picture = await loadPicture(clip).catch(() => undefined);
        if (!picture) {
            return undefined;
        }
        if (this.isDestroyed || !this.clips.has(index)) {
            close(picture);
            return undefined;
        }
        this.pictures.set(index, picture);
        return picture;
    }

    private keepOnly(indexes: number[]): void {
        for (const index of [...this.clips.keys()]) {
            if (!indexes.includes(index)) {
                const picture = this.pictures.get(index);
                this.clips.delete(index);
                this.pictures.delete(index);
                if (picture) {
                    close(picture);
                }
            }
        }
    }

    private readonly stopWhenHidden = () => {
        if (document.hidden && this.isPlaying) {
            this.stop();
            this.onEnd?.();
        }
    };
}

async function loadPicture(clip: Clip): Promise<Picture | undefined> {
    if (clip.kind === 'photo' && clip.src) {
        return loadImage(clip.src);
    }
    const blob = clip.key ? await loadMedia(clip.key) : undefined;
    if (!blob || clip.kind === 'photo') {
        return blob && loadImageBlob(blob);
    }
    const video = await openVideo(blob);
    if (video) {
        await seek(video, clip.start);
    }
    return video;
}

function pause(picture: Picture): void {
    if (picture instanceof HTMLVideoElement) {
        picture.pause();
    }
}

function close(picture: Picture): void {
    if (picture instanceof HTMLVideoElement) {
        closeVideo(picture);
    }
}
