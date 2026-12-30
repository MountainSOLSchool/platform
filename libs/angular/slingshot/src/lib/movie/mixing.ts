import type { Project, Scene } from '../model';
import { sceneStart, totalSeconds } from './time';

const UNDER_VOICE = 0.15;
const WITHOUT_VOICE = 0.6;

/** One recording's place in the sound track. */
export interface SoundPart {
    key: string;
    /** Where the used part starts in the recording, in seconds. */
    from: number;
    /** When it is heard, in seconds after the start of the track. */
    at: number;
    seconds: number;
    volume: number;
    /** The video makes no sense without it: a voice, or the student talking. */
    isNeeded: boolean;
    sceneName: string;
}

function soundsOf(scene: Scene): Omit<SoundPart, 'at'>[] {
    const { clip, voice, seconds, name: sceneName } = scene;
    const isTalking = scene.live && clip?.kind === 'video';
    const sounds: Omit<SoundPart, 'at'>[] = [];
    if (clip?.kind === 'video') {
        sounds.push({
            key: clip.key,
            from: clip.start,
            seconds: Math.min(seconds, clip.duration - clip.start),
            volume: isTalking ? 1 : voice ? UNDER_VOICE : WITHOUT_VOICE,
            isNeeded: isTalking,
            sceneName,
        });
    }
    if (voice && !isTalking) {
        sounds.push({
            key: voice.key,
            from: 0,
            seconds: Math.min(seconds, voice.duration),
            volume: 1,
            isNeeded: true,
            sceneName,
        });
    }
    return sounds;
}

/** What is heard between two moments of the video. */
export function planSound(
    project: Project,
    from = 0,
    to = totalSeconds(project)
): SoundPart[] {
    return project.scenes.flatMap((scene, index) => {
        const start = sceneStart(project, index);
        return soundsOf(scene).flatMap((sound) => {
            const begin = Math.max(from, start);
            const end = Math.min(to, start + sound.seconds);
            return end > begin
                ? [
                      {
                          ...sound,
                          from: sound.from + begin - start,
                          at: begin - from,
                          seconds: end - begin,
                      },
                  ]
                : [];
        });
    });
}
