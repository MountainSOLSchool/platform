import { CARD_SECONDS, type Project } from '../model';

export interface SceneMoment {
    /** -1 on the Mountain SOL card. */
    index: number;
    /** Seconds since the scene began. */
    localTime: number;
    /** When the scene begins in the video. */
    start: number;
}

export function sceneStart(project: Project, index: number): number {
    return project.scenes
        .slice(0, index)
        .reduce((sum, scene) => sum + scene.seconds, 0);
}

export function totalSeconds(project: Project): number {
    return sceneStart(project, project.scenes.length) + CARD_SECONDS;
}

export function sceneAt(project: Project, t: number): SceneMoment {
    let start = 0;
    for (const [index, scene] of project.scenes.entries()) {
        if (t < start + scene.seconds) {
            return { index, localTime: t - start, start };
        }
        start += scene.seconds;
    }
    return { index: -1, localTime: t - start, start };
}
