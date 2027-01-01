import { inject, Injectable } from '@angular/core';
import type { Clip, Project, Scene, VideoClip, Voice } from '../model';
import { clipFromFile, deleteMedia, voiceFromFile } from '../movie';
import { StorageWarning } from './storage-warning';
import { Notices } from './notices';
import { voiceWarning } from './project';
import { SlingshotStore, type Take } from './slingshot-store';

/** Puts recordings and picked files into scenes, and says so when it can't. */
@Injectable()
export class Recordings {
    private readonly store = inject(SlingshotStore);
    private readonly notices = inject(Notices);
    private readonly storageWarning = inject(StorageWarning);
    private readonly partsChosen = new Set<string>();

    /** Whether it worked. A scene that has a clip then has two to pick from. */
    async keepClip(
        project: Project,
        index: number,
        file: Blob,
        wasCutShort = false
    ): Promise<boolean> {
        try {
            const clip = await clipFromFile(
                file,
                project.scenes[index].seconds
            );
            return await this.keep(project, index, { clip, wasCutShort });
        } catch (error) {
            this.notices.showError(
                error,
                'That file couldn’t be opened. Please choose another one.'
            );
            return false;
        }
    }

    async keepVoice(
        project: Project,
        index: number,
        file: Blob,
        wasCutShort = false
    ): Promise<boolean> {
        try {
            const voice = await voiceFromFile(file);
            return await this.keep(project, index, { voice, wasCutShort });
        } catch (error) {
            this.notices.showError(
                error,
                'That recording couldn’t be opened. Please try again.'
            );
            return false;
        }
    }

    /** One of our free clips. Its sound was left out, and its start is ready. */
    async useFreeClip(
        project: Project,
        index: number,
        file: Blob,
        credit: string
    ): Promise<boolean> {
        try {
            const clip = await clipFromFile(
                file,
                project.scenes[index].seconds
            );
            if (clip.kind !== 'video') return false;
            return await this.keep(project, index, {
                clip: { ...clip, start: 0, credit },
                wasCutShort: false,
            });
        } catch (error) {
            this.notices.showError(
                error,
                'That clip couldn’t be opened. Please choose another one.'
            );
            return false;
        }
    }

    /** Our own footage can always be picked again, so only recordings wait. */
    useFootage(project: Project, index: number, clip: Clip): void {
        this.place(project, index, { clip, wasCutShort: false });
    }

    accept(take: Take): void {
        this.store.accept(take);
        const scene = this.store
            .find(take.projectId)
            ?.scenes.find(({ clip, voice }) =>
                take.clip
                    ? clip?.key === take.clip.key
                    : voice?.key === take.voice?.key
            );
        if (scene) this.warnAbout(scene, take);
    }

    /**
     * Whether the part of a new clip is chosen and only its sound is left.
     * Remembered for this visit, also when the phone reloads the page.
     */
    isPartChosen({ key }: VideoClip): boolean {
        return this.partsChosen.has(key) || readMark(key);
    }

    rememberPart({ key }: VideoClip): void {
        this.partsChosen.add(key);
        writeMark(key);
    }

    private async keep(
        project: Project,
        index: number,
        recording: Omit<Take, 'projectId' | 'replaces'>
    ): Promise<boolean> {
        const { id, scenes } = project;
        // Opening a long file takes a while, and the scene can change meanwhile.
        if (this.store.find(id)?.scenes[index]?.name !== scenes[index].name) {
            const key = recording.clip?.key ?? recording.voice?.key;
            if (key) await deleteMedia(key);
            return false;
        }
        this.place(project, index, recording);
        void this.storageWarning.showOnce();
        return true;
    }

    private place(
        { id }: Project,
        index: number,
        recording: Omit<Take, 'projectId' | 'replaces'>
    ): void {
        const { clip, voice, wasCutShort } = recording;
        const old = this.store.find(id)?.scenes[index];
        const replaces = (clip ? old?.clip : old?.voice)?.key;
        if (replaces) {
            this.store.offer({ projectId: id, replaces, ...recording });
            return;
        }
        if (clip) this.store.setClip(id, index, clip);
        if (voice) this.store.setVoice(id, index, voice);
        const scene = this.store.find(id)?.scenes[index];
        if (scene) this.warnAbout(scene, { voice, wasCutShort });
    }

    private warnAbout(
        scene: Scene,
        { voice, wasCutShort }: { voice?: Voice; wasCutShort: boolean }
    ): void {
        const about = [
            wasCutShort &&
                'The recording stopped early. Play it to check that everything is there.',
            voice && voiceWarning(scene),
        ].filter(Boolean);
        if (about.length) this.notices.show(about.join(' '));
    }
}

const markOf = (key: string): string => `slingshot-part-${key}`;

function readMark(key: string): boolean {
    try {
        return !!sessionStorage.getItem(markOf(key));
    } catch {
        return false;
    }
}

function writeMark(key: string): void {
    try {
        sessionStorage.setItem(markOf(key), '1');
    } catch {
        // Some private tabs have no storage. It only means choosing again.
    }
}
