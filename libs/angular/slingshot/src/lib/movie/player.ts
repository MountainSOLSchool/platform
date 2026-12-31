import type { Clip, Project, VideoClip } from '../model';
import { isCutting } from './cuts';
import { drawFrame, loadDrawingParts, type Picture } from './draw';
import {
    closeVideo,
    loadImage,
    loadImageBlob,
    openVideo,
    seek,
} from './elements';
import { LastPicture } from './last-picture';
import { planSound } from './mixing';
import { renderSound, setSession, wakeSpeaker } from './sound';
import { closeStill, openStill } from './still';
import { loadMedia } from './storage';
import { sceneAt, sceneStart, totalSeconds } from './time';

const WIDTH = 540;
const HEIGHT = 960;
/** Just before the end, so the last picture shows and not the one after it. */
const LAST_MOMENT = 0.01;
/** Hides the click when one sound takes over from another. */
const SWAP_SECONDS = 0.02;
/** A slow phone draws at least one picture in this time. */
const LAST_PICTURE_SECONDS = 0.15;
/** While a finger drags along the bar, the sound waits until it rests. */
const DRAG_MS = 120;

export interface PlayerOptions {
    from?: number;
    to?: number;
    /** The moment to begin at, when it isn't `from`. */
    at?: number;
    isSilent?: boolean;
}

/** Never outlives the playing: another app can silence its context for good. */
interface Speaker {
    context: AudioContext;
    source: AudioBufferSourceNode;
    volume: GainNode;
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
    private readonly last = new LastPicture(WIDTH, HEIGHT);
    private card: HTMLImageElement | undefined;
    private speaker: Speaker | undefined;
    private sound: { plan: string; buffer: AudioBuffer } | undefined;
    private mixing: Promise<AudioBuffer | undefined> | undefined;
    /** While playing: when the first moment of the video would have been. */
    private startedAt = 0;
    private lastSeek = -Infinity;
    private soundTimer?: ReturnType<typeof setTimeout>;
    private needsPicture = false;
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
        { from = 0, to, at = from, isSilent = false }: PlayerOptions = {}
    ) {
        this.project = { ...project, scenes: [...project.scenes] };
        this.from = from;
        this.to = Math.min(to ?? Infinity, totalSeconds(project));
        this.t = at >= from && at < this.to ? at : from;
        this.isSilent = isSilent;
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        this.context = canvas.getContext('2d');
        document.addEventListener('visibilitychange', this.stopWhenHidden);
        this.shown = this.showFirst();
        this.ready = this.shown.then(async () => {
            await this.mixSound();
        });
    }

    /** In seconds of the whole video, also when only a part is played. */
    get time(): number {
        return this.t;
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
        const buffer = audio && (await this.mixSound());
        if (turn !== this.turn) {
            return;
        }
        if (this.t >= this.to - LAST_MOMENT) {
            this.t = this.from;
        }
        this.startedAt = performance.now() - this.t * 1000;
        if (audio && buffer) {
            this.startSpeaker(audio, buffer);
        }
        this.run(turn);
    }

    /** Shows this moment of the whole video, or goes on playing from it. */
    seek(t: number): void {
        if (this.isDestroyed) {
            return;
        }
        this.t = Math.min(this.to, Math.max(this.from, t));
        if (!this.isPlaying) {
            void this.showMoment();
            return;
        }
        const now = performance.now();
        const isDragging = now - this.lastSeek < DRAG_MS;
        this.startedAt = now - this.t * 1000;
        this.lastSeek = now;
        this.lastFollow = -Infinity;
        clearTimeout(this.soundTimer);
        if (!isDragging) {
            this.restartSpeaker();
            return;
        }
        if (this.speaker) {
            fadeOut(this.speaker);
        }
        this.soundTimer = setTimeout(() => this.restartSpeaker(), DRAG_MS);
    }

    /**
     * Takes over new volumes and effects without opening the clips again. The
     * sound is mixed in the background, and playing goes over to it.
     */
    restyle({ levels, isEffectMuted, scenes }: Project): void {
        this.project = {
            ...this.project,
            levels,
            isEffectMuted,
            scenes: this.project.scenes.map((scene, k) => ({
                ...scene,
                effect: scenes[k]?.effect,
                cut: scenes[k]?.cut,
            })),
        };
        if (this.isDestroyed) {
            return;
        }
        this.last.forget();
        if (!this.isPlaying) {
            void this.showMoment();
        }
        if (!this.isSilent) {
            void this.mixSound();
        }
    }

    stop(): void {
        this.turn++;
        this.isPlaying = false;
        clearTimeout(this.soundTimer);
        if (this.speaker) {
            this.speaker.source.stop();
            this.speaker.volume.disconnect();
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
        this.last.close();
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
        void this.showMoment();
    }

    /**
     * Shows the clip at the current moment. Skips the positions a finger passed
     * while the last one was loading.
     */
    private async showMoment(): Promise<void> {
        this.needsPicture = true;
        if (this.isSeeking) {
            return;
        }
        this.isSeeking = true;
        while (this.needsPicture && !this.isPlaying && !this.isDestroyed) {
            this.needsPicture = false;
            const { index, localTime } = sceneAt(this.project, this.shownTime);
            const picture = await this.open(index);
            const clip = this.project.scenes[index]?.clip;
            if (
                picture instanceof HTMLVideoElement &&
                clip?.kind === 'video' &&
                !this.isPlaying
            ) {
                await seek(picture, momentOf(clip, localTime, picture));
            }
            await this.openBefore(index, localTime);
            if (sceneAt(this.project, this.shownTime).index === index) {
                this.paint();
            }
        }
        this.isSeeking = false;
    }

    /** Where a change of scene comes from, when it wasn't just played. */
    private async openBefore(index: number, localTime: number): Promise<void> {
        const { project } = this;
        if (
            !this.showsCut(index) ||
            !isCutting(project, index, localTime) ||
            this.last.before(index)
        ) {
            return;
        }
        const { clip, seconds } = project.scenes[index - 1];
        const end = seconds - LAST_MOMENT;
        const moment =
            clip?.kind === 'video'
                ? momentOf(clip, end, clip) - clip.start
                : end;
        const still =
            clip &&
            (await openStill(clip, moment, {
                width: WIDTH,
                height: HEIGHT,
            }).catch(() => undefined));
        if (!this.isDestroyed && this.project === project) {
            this.last.keep(project, index - 1, end, still);
        }
        closeStill(still);
    }

    /** A scene played alone begins with itself, not with the one before. */
    private showsCut(index: number): boolean {
        return index > 0 && this.from < sceneStart(this.project, index);
    }

    private async showFirst(): Promise<void> {
        [this.card] = await Promise.all([
            loadDrawingParts(this.project),
            this.showMoment(),
        ]);
        await this.showMoment();
    }

    /** One at a time. What changes meanwhile is mixed before this is done. */
    private mixSound(): Promise<AudioBuffer | undefined> {
        this.mixing ??= this.mixLatest().finally(
            () => (this.mixing = undefined)
        );
        return this.mixing;
    }

    private async mixLatest(): Promise<AudioBuffer | undefined> {
        for (;;) {
            const parts = planSound(this.project, this.from, this.to);
            const plan = JSON.stringify(parts);
            if (this.sound?.plan === plan) {
                return this.sound.buffer;
            }
            try {
                const { buffer, missing } = await renderSound(
                    parts,
                    this.to - this.from,
                    this.loading.signal
                );
                this.sound = { plan, buffer };
                this.missingSound = missing.map(({ sceneName }) => sceneName);
                this.restartSpeaker();
            } catch {
                this.missingSound = parts
                    .filter(({ isNeeded }) => isNeeded)
                    .map(({ sceneName }) => sceneName);
                return undefined;
            }
        }
    }

    private startSpeaker(context: AudioContext, buffer: AudioBuffer): void {
        const source = context.createBufferSource();
        const volume = context.createGain();
        const now = context.currentTime;
        source.buffer = buffer;
        source.connect(volume).connect(context.destination);
        volume.gain.setValueAtTime(0, now);
        volume.gain.linearRampToValueAtTime(1, now + SWAP_SECONDS);
        const t = (performance.now() - this.startedAt) / 1000;
        source.start(0, Math.max(0, t - this.from));
        this.speaker = { context, source, volume };
    }

    /** Goes over to the newest sound, at the moment that is playing. */
    private restartSpeaker(): void {
        if (this.speaker && this.sound) {
            fadeOut(this.speaker);
            this.startSpeaker(this.speaker.context, this.sound.buffer);
        }
    }

    /** What the picture is of. At the very end that's still the last one. */
    private get shownTime(): number {
        return Math.min(this.t, this.to - LAST_MOMENT);
    }

    private run(turn: number): void {
        let current: number | undefined;
        const tick = () => {
            if (turn !== this.turn) {
                return;
            }
            this.t = Math.max(
                this.from,
                (performance.now() - this.startedAt) / 1000
            );
            if (this.t >= this.to) {
                this.rewind();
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

    private rewind(): void {
        this.stop();
        this.t = this.from;
        this.onEnd?.();
        void this.showMoment();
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
        const t = this.shownTime;
        const { index } = sceneAt(this.project, t);
        const picture = this.pictures.get(index);
        drawFrame(
            this.context,
            this.project,
            t,
            picture,
            this.card,
            this.showsCut(index) ? this.last.before(index) : undefined
        );
        if (this.isPlaying) {
            this.last.notice(this.project, t, picture, LAST_PICTURE_SECONDS);
        }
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

/** Within the recording, as a scene can be longer than its clip. */
export function momentOf(
    clip: VideoClip,
    localTime: number,
    { duration }: { duration: number }
): number {
    const last = (Number.isFinite(duration) ? duration : clip.duration) - 0.05;
    return Math.max(0, Math.min(clip.start + localTime, last));
}

function fadeOut({ context, source, volume }: Speaker): void {
    const now = context.currentTime;
    volume.gain.cancelScheduledValues(now);
    volume.gain.setValueAtTime(volume.gain.value, now);
    volume.gain.linearRampToValueAtTime(0, now + SWAP_SECONDS);
    source.stop(now + SWAP_SECONDS);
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
