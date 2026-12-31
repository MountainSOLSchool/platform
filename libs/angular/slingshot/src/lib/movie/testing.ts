import type { Project, Scene, VideoClip } from '../model';

export function testClip(changes: Partial<VideoClip> = {}): VideoClip {
    return {
        kind: 'video',
        key: 'clip',
        duration: 12,
        start: 1,
        poster: '',
        ...changes,
    };
}

export function testScene(changes: Partial<Scene> = {}): Scene {
    return {
        name: 'Scene',
        seconds: 10,
        shot: 'wide',
        hint: '',
        say: '',
        live: false,
        ...changes,
    };
}

export function testProject(scenes: Partial<Scene>[]): Project {
    return {
        id: 'p',
        title: 'Test',
        ideaId: 'own',
        answers: {},
        layoutId: '',
        scenes: scenes.map(testScene),
        captions: true,
        checks: {},
    };
}
