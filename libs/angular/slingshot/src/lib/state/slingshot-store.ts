import { computed, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { firstPlaces } from '../content/effects';
import { ideaOf } from '../content/ideas';
import {
    type AnswerKey,
    type CaptionStyle,
    type Clip,
    type CutId,
    EVEN_LEVELS,
    type LevelKind,
    type Music,
    type Project,
    type Scene,
    type SceneEffect,
    type SpokenWords,
    type Voice,
} from '../model';
import {
    deleteMedia,
    loadProjects,
    openDraft,
    removeProject,
    saveProject,
} from '../movie';
import {
    blankProject,
    daysUntilDue,
    exampleProject,
    mediaKeys,
    withAnswer,
    withLayout,
    withSeconds,
} from './project';

export interface MadeVideo {
    projectId: string;
    file: Blob;
    url: string;
}

/** A new recording for a scene that has one. The old one stays until they choose. */
export interface Take {
    projectId: string;
    /** The recording it would take the place of. */
    replaces: string;
    clip?: Clip;
    voice?: Voice;
    wasCutShort: boolean;
}

/** For typing. Everything else is saved at once. */
const SAVE_DELAY_MS = 400;
const RETRY_DELAY_MS = 5000;

/** Every video on this phone. Changes are saved here and go nowhere else. */
@Injectable()
export class SlingshotStore {
    private readonly document = inject(DOCUMENT);

    private readonly list = signal<Project[]>([exampleProject()]);
    private readonly today = signal(new Date());
    private readonly made = signal<MadeVideo | undefined>(undefined);
    private readonly takes = signal<Take[]>([]);
    private readonly problem = signal('');

    /** The student's own videos. */
    readonly projects = computed(() =>
        this.list().filter(({ isExample }) => !isExample)
    );
    /** Theirs to try things in: it's never saved, so it's whole next time. */
    readonly example = computed(() =>
        this.list().find(({ isExample }) => isExample)
    );
    readonly madeVideo = this.made.asReadonly();
    /** Undefined once the deadline has passed. */
    readonly daysLeft = computed(() => daysUntilDue(this.today()));
    /** Why the last change isn't saved, until it is. */
    readonly saveProblem = this.problem.asReadonly();

    private timer?: ReturnType<typeof setTimeout>;
    /** Projects changed or deleted here since they were last saved. */
    private readonly unsaved = new Set<string>();
    /** When each project last changed here, counted in changes. */
    private readonly changedAt = new Map<string, number>();
    private changeCount = 0;
    /** Recordings a project dropped, deleted once it is saved without them. */
    private readonly unusedKeys = new Map<string, string[]>();
    private saving: Promise<void> = Promise.resolve();
    private readonly otherTabs =
        typeof BroadcastChannel === 'undefined'
            ? undefined
            : new BroadcastChannel('slingshot');

    readonly ready: Promise<void> = this.load();

    constructor() {
        const window = this.document.defaultView;
        this.document.addEventListener('visibilitychange', () => {
            if (this.document.hidden) {
                void this.saveNow();
                return;
            }
            this.today.set(new Date());
            void this.load();
        });
        window?.addEventListener('pagehide', () => void this.saveNow());
        // Back and forward can show an old copy of the page.
        window?.addEventListener(
            'pageshow',
            ({ persisted }) => persisted && void this.load()
        );
        this.otherTabs?.addEventListener('message', () => void this.load());
    }

    find(id: string): Project | undefined {
        return this.list().find((project) => project.id === id);
    }

    /** Opens the last untouched video again instead of piling up empty ones. */
    start(): Project {
        const untouched = this.list().find(
            ({ ideaId, title }) => !ideaId && !title
        );
        if (untouched) return untouched;
        const project = blankProject(newId());
        this.list.update((projects) => [project, ...projects]);
        this.saveSoon(project.id);
        return project;
    }

    remove(id: string): void {
        const project = this.find(id);
        if (!project || project.isExample) return;
        this.list.update((projects) => projects.filter((p) => p !== project));
        this.drop(id, mediaKeys(project));
        this.forgetMade(id);
        this.saveSoon(id);
        void this.saveNow();
    }

    /** Adds a video that was started on another phone. */
    async open(file: Blob): Promise<Project> {
        await this.ready;
        const project = await openDraft(file, newId());
        this.list.update((projects) => [project, ...projects]);
        this.saveSoon(project.id);
        await this.saveNow();
        return project;
    }

    chooseIdea(id: string, ideaId: string): void {
        this.change(id, (project) => {
            const before = ideaOf(project.ideaId)?.name ?? 'My video';
            const isNamed = !!project.title && project.title !== before;
            return {
                ...project,
                ideaId,
                title: isNamed
                    ? project.title
                    : (ideaOf(ideaId)?.name ?? 'My video'),
            };
        });
        void this.saveNow();
    }

    answer(id: string, key: AnswerKey, answer: string): void {
        this.changeVideo(id, (project) => withAnswer(project, key, answer));
    }

    chooseLayout(id: string, layoutId: string): void {
        this.changeVideo(
            id,
            (project) => withLayout(project, layoutId).project
        );
        void this.saveNow();
    }

    rename(id: string, title: string): void {
        this.change(id, (project) => ({ ...project, title }));
    }

    check(id: string, key: string, isChecked: boolean): void {
        this.change(id, (project) => ({
            ...project,
            checks: { ...project.checks, [key]: isChecked },
        }));
        void this.saveNow();
    }

    showCaptions(id: string, captions: boolean): void {
        this.changeVideo(id, (project) => ({ ...project, captions }));
        void this.saveNow();
    }

    setClip(id: string, index: number, clip: Clip): void {
        this.changeVideo(id, (project) => ({
            ...withScene(project, index, (scene) =>
                withSeconds(
                    {
                        ...scene,
                        clip:
                            clip.kind === 'video'
                                ? { ...clip, needsReview: true }
                                : clip,
                        live: scene.live && clip.kind === 'video',
                        isClipMuted: false,
                        // Its places belong to the old picture.
                        effect: scene.effect && {
                            ...scene.effect,
                            points: firstPlaces(scene.effect.id),
                        },
                    },
                    scene.seconds
                )
            ),
            // New people may be in it. Our own footage has none to ask.
            checks:
                clip.key && !clip.credit
                    ? { ...project.checks, consent: false }
                    : project.checks,
        }));
        void this.saveNow();
    }

    setVoice(id: string, index: number, voice: Voice): void {
        this.changeScene(id, index, (scene) => ({
            ...scene,
            voice,
            live: false,
        }));
        void this.saveNow();
    }

    /** Holds a new recording beside the old one until they pick. */
    offer(take: Take): void {
        const earlier = this.takes().filter(
            ({ replaces }) => replaces === take.replaces
        );
        this.takes.update((takes) => [
            ...takes.filter((other) => !earlier.includes(other)),
            take,
        ]);
        earlier.forEach(deleteTake);
    }

    takeFor(recording: Clip | Voice | undefined): Take | undefined {
        const key = recording?.key;
        return key
            ? this.takes().find(({ replaces }) => replaces === key)
            : undefined;
    }

    accept(take: Take): void {
        this.takes.update((takes) =>
            takes.filter(({ replaces }) => replaces !== take.replaces)
        );
        const { projectId, replaces, clip, voice } = take;
        const index =
            this.find(projectId)?.scenes.findIndex(
                (scene) =>
                    (clip ? scene.clip?.key : scene.voice?.key) === replaces
            ) ?? -1;
        if (index < 0) return;
        if (clip) this.setClip(projectId, index, clip);
        if (voice) this.setVoice(projectId, index, voice);
    }

    decline(take: Take): void {
        this.takes.update((takes) =>
            takes.filter(({ replaces }) => replaces !== take.replaces)
        );
        deleteTake(take);
    }

    setLive(id: string, index: number, live: boolean): void {
        this.changeScene(id, index, (scene) => ({ ...scene, live }));
        void this.saveNow();
    }

    muteClip(id: string, index: number, isClipMuted: boolean): void {
        this.changeScene(id, index, (scene) => ({ ...scene, isClipMuted }));
        void this.saveNow();
    }

    /** The part to use and its sound have been chosen. */
    finishReview(id: string, index: number): void {
        this.changeScene(id, index, (scene) =>
            scene.clip?.kind === 'video'
                ? { ...scene, clip: { ...scene.clip, needsReview: false } }
                : scene
        );
        void this.saveNow();
    }

    setEffect(id: string, index: number, effect?: SceneEffect): void {
        this.changeScene(id, index, (scene) => ({ ...scene, effect }));
    }

    /** How this scene changes to the next one. */
    setCut(id: string, index: number, cut?: CutId): void {
        this.changeScene(id, index, (scene) => ({ ...scene, cut }));
        void this.saveNow();
    }

    muteEffects(id: string, isEffectMuted: boolean): void {
        this.changeVideo(id, (project) => ({ ...project, isEffectMuted }));
        void this.saveNow();
    }

    setMusic(id: string, music: Music | undefined): void {
        this.changeVideo(id, (project) => ({ ...project, music }));
        void this.saveNow();
    }

    setLevel(id: string, kind: LevelKind, level: number): void {
        this.changeVideo(id, (project) => ({
            ...project,
            levels: { ...EVEN_LEVELS, ...project.levels, [kind]: level },
        }));
    }

    styleCaptions(id: string, captionStyle: CaptionStyle): void {
        this.changeVideo(id, (project) => ({ ...project, captionStyle }));
    }

    /** `key` is the voice or the clip that the words were heard in. */
    setSpoken(id: string, key: string, spoken: SpokenWords): void {
        this.changeVideo(id, (project) => ({
            ...project,
            scenes: project.scenes.map((scene) => {
                const { clip, voice } = scene;
                if (voice?.key === key) {
                    return { ...scene, voice: { ...voice, spoken } };
                }
                return clip?.kind === 'video' && clip.key === key
                    ? { ...scene, clip: { ...clip, spoken } }
                    : scene;
            }),
        }));
        void this.saveNow();
    }

    setWords(id: string, index: number, say: string): void {
        this.changeScene(id, index, (scene) => ({ ...scene, say }));
    }

    setSeconds(id: string, index: number, seconds: number): void {
        this.changeScene(id, index, (scene) => withSeconds(scene, seconds));
        void this.saveNow();
    }

    setStart(id: string, index: number, start: number): void {
        this.changeScene(id, index, (scene) =>
            scene.clip?.kind === 'video'
                ? { ...scene, clip: { ...scene.clip, start } }
                : scene
        );
        void this.saveNow();
    }

    keepMade(projectId: string, file: Blob): void {
        this.forgetMade();
        this.made.set({ projectId, file, url: URL.createObjectURL(file) });
        this.change(projectId, (project) => ({ ...project, isMade: true }));
        void this.saveNow();
    }

    /** Whether the finished video is still here, not only made once before. */
    hasMade(projectId: string): boolean {
        return this.made()?.projectId === projectId;
    }

    saveNow(): Promise<void> {
        clearTimeout(this.timer);
        // One at a time, so an older version never lands on a newer one.
        this.saving = this.saving.then(() => this.saveChanged());
        return this.saving;
    }

    private async saveChanged(): Promise<void> {
        if (!this.unsaved.size) return;
        const results = await Promise.allSettled(
            [...this.unsaved].map((id) => this.save(id))
        );
        const failed = results.find(({ status }) => status === 'rejected');
        if (failed?.status === 'rejected') {
            this.problem.set(describeProblem(failed.reason));
            this.saveAfter(RETRY_DELAY_MS);
        } else {
            this.problem.set('');
            // Something changed while saving.
            if (this.unsaved.size) this.saveAfter(SAVE_DELAY_MS);
        }
        if (results.some(({ status }) => status === 'fulfilled')) {
            this.otherTabs?.postMessage('saved');
        }
    }

    private async save(id: string): Promise<void> {
        const project = this.find(id);
        const unused = this.unusedKeys.get(id) ?? [];
        await (project ? saveProject(project) : removeProject(id));
        if (this.find(id) === project) this.unsaved.delete(id);
        this.unusedKeys.set(
            id,
            (this.unusedKeys.get(id) ?? []).filter(
                (key) => !unused.includes(key)
            )
        );
        await Promise.allSettled(unused.map((key) => deleteMedia(key)));
    }

    /** What's saved, except for projects that changed here in the meantime. */
    private async load(): Promise<void> {
        const start = this.changeCount;
        let saved: Project[];
        try {
            saved = ((await loadProjects()) ?? []).filter(
                ({ isExample }) => !isExample
            );
        } catch {
            this.problem.set(
                'Your videos couldn’t be opened. They are still on your phone. Close this page and open it again.'
            );
            return;
        }
        const isNewerHere = (id: string) =>
            this.unsaved.has(id) || (this.changedAt.get(id) ?? 0) > start;
        const here = this.projects();
        const savedIds = new Set(saved.map(({ id }) => id));
        const merged = [
            ...here.filter(({ id }) => !savedIds.has(id) && isNewerHere(id)),
            ...saved.flatMap((project) => {
                const mine = here.find(({ id }) => id === project.id);
                if (isNewerHere(project.id)) return mine ? [mine] : [];
                // The same object, so nothing on screen starts over.
                return [mine && isSame(mine, project) ? mine : project];
            }),
        ];
        const made = this.made()?.projectId;
        if (
            made &&
            here.find(({ id }) => id === made) !==
                merged.find(({ id }) => id === made)
        ) {
            this.forgetMade();
        }
        const example = this.example() ?? exampleProject();
        this.list.set([...merged, example]);
        if (!this.unsaved.size) this.problem.set('');
        this.dropOrphanedTakes();
    }

    private changeScene(
        id: string,
        index: number,
        change: (scene: Scene) => Scene
    ): void {
        this.changeVideo(id, (project) => withScene(project, index, change));
    }

    /** For changes that show in the video, so a finished one is out of date. */
    private changeVideo(
        id: string,
        change: (project: Project) => Project
    ): void {
        this.change(id, (project) => ({ ...change(project), isMade: false }));
        this.forgetMade(id);
    }

    private change(id: string, change: (project: Project) => Project): void {
        const before = this.find(id);
        if (!before) return;
        const after = change(before);
        this.list.update((projects) =>
            projects.map((project) => (project === before ? after : project))
        );
        const used = new Set(mediaKeys(after));
        this.drop(
            id,
            mediaKeys(before).filter((key) => !used.has(key))
        );
        this.saveSoon(id);
    }

    private drop(id: string, keys: string[]): void {
        this.unusedKeys.set(id, [...(this.unusedKeys.get(id) ?? []), ...keys]);
        this.dropOrphanedTakes();
    }

    /** A take can't wait for a scene that no longer has the old recording. */
    private dropOrphanedTakes(): void {
        const used = new Set(this.list().flatMap(mediaKeys));
        const orphans = this.takes().filter(
            ({ replaces }) => !used.has(replaces)
        );
        if (!orphans.length) return;
        this.takes.update((takes) =>
            takes.filter((take) => !orphans.includes(take))
        );
        orphans.forEach(deleteTake);
    }

    private forgetMade(projectId = this.made()?.projectId): void {
        const made = this.made();
        if (!made || made.projectId !== projectId) return;
        URL.revokeObjectURL(made.url);
        this.made.set(undefined);
    }

    private saveSoon(id: string): void {
        if (this.find(id)?.isExample) return;
        this.unsaved.add(id);
        this.changedAt.set(id, ++this.changeCount);
        this.saveAfter(SAVE_DELAY_MS);
    }

    private saveAfter(delay: number): void {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.saveNow(), delay);
    }
}

function withScene(
    project: Project,
    index: number,
    change: (scene: Scene) => Scene
): Project {
    return {
        ...project,
        scenes: project.scenes.map((scene, k) =>
            k === index ? change(scene) : scene
        ),
    };
}

function isSame(a: Project, b: Project): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

function deleteTake({ clip, voice }: Take): void {
    for (const key of [clip?.key, voice?.key]) {
        if (key) void deleteMedia(key).catch(() => undefined);
    }
}

function describeProblem(error: unknown): string {
    return error instanceof Error && error.name === 'StorageFullError'
        ? 'Your phone is out of space, so your last change isn’t saved. Keep this page open and delete something you don’t need, and it will be saved.'
        : 'Your last change isn’t saved yet. Keep this page open while it tries again.';
}

function newId(): string {
    return Math.random().toString(36).slice(2, 10);
}
