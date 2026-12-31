import { layoutOf } from '../content/layouts';
import { footageClip } from '../content/footage';
import { QUESTIONS } from '../content/questions';
import {
    type AnswerKey,
    type Answers,
    CARD_SECONDS,
    type Clip,
    type LayoutScene,
    MAX_SECONDS,
    type Project,
    type Scene,
    type VideoClip,
} from '../model';

export const STAGES = ['Topic', 'Plan', 'Film', 'Voice', 'Finish'] as const;
export const MIN_SCENE_SECONDS = 3;

const DUE = new Date(2027, 1, 5);
const HOME = '/slingshot';

export function blankProject(id: string): Project {
    return {
        id,
        title: '',
        ideaId: '',
        answers: {},
        layoutId: '',
        scenes: [],
        captions: true,
        checks: {},
    };
}

export function exampleProject(): Project {
    // Written to fit the photos: a flooded trail, woodland plants, and
    // students laying logs across the mud.
    const answers: Answers = {
        problem:
            'When it rains, our trail fills with water. People walk around it to stay dry, and they step on the plants along the edge.',
        why: 'I have walked this trail since I was little. Every year it gets wider, and fewer plants come up in the spring.',
        fix: 'We are laying logs across the wet spots so people have a dry place to step. Our class can fix one spot in an afternoon.',
        act: 'If you hike in the rain, stay on the trail, even when it is muddy. And come help us move logs.',
    };
    const scenes = scenesFor('fix', answers);
    scenes[0].say = 'This is our trail after it rains.';
    scenes[0].clip = footageClip('creek');
    scenes[1].clip = footageClip('violets');
    scenes[3].clip = footageClip('mud');
    return {
        ...blankProject('example'),
        isExample: true,
        title: 'Fixing our muddy trail',
        ideaId: 'own',
        answers,
        layoutId: 'fix',
        scenes,
    };
}

/** Whole days until videos are due, or nothing once that day has passed. */
export function daysUntilDue(now: Date): number | undefined {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((DUE.getTime() - today.getTime()) / 86_400_000);
    return days < 0 ? undefined : days;
}

export function isPlanned({ answers, layoutId }: Project): boolean {
    return !!layoutId && QUESTIONS.every(({ key }) => !!answers[key]?.trim());
}

export const hasSound = (scene: Scene): boolean => scene.live || !!scene.voice;

/** Effects in scenes and changes between them. The last scene has no next one. */
export function effectCount({ scenes }: Project): number {
    return scenes.reduce(
        (sum, { effect, cut }, k) =>
            sum + (effect ? 1 : 0) + (cut && k < scenes.length - 1 ? 1 : 0),
        0
    );
}

/** Projects from before there was a review have clips without the mark. */
export const needsReview = (clip: Clip | undefined): boolean =>
    clip?.kind === 'video' && !!clip.needsReview;

/** The next scene to work on in Film: clips waiting for choices come first. */
export function nextToFilm({ scenes }: Project): number {
    const waiting = scenes.findIndex(({ clip }) => needsReview(clip));
    return waiting < 0 ? scenes.findIndex(({ clip }) => !clip) : waiting;
}

export type ClipSound = 'talking' | 'background' | 'none';

/** What is heard from a scene's own clip. */
export function clipSoundOf({ live, isClipMuted }: Scene): ClipSound {
    if (live) return 'talking';
    return isClipMuted ? 'none' : 'background';
}

/** Differences too small to see don't count. */
export function clipFit(
    { duration }: VideoClip,
    seconds: number
): 'longer' | 'shorter' | 'same' {
    if (duration > seconds + 0.3) return 'longer';
    return duration < seconds - 0.5 ? 'shorter' : 'same';
}

/** Whether each stage is done, in the order of `STAGES`. */
export function stagesDone(project: Project): boolean[] {
    const { scenes } = project;
    return [
        !!project.ideaId,
        isPlanned(project),
        scenes.length > 0 && nextToFilm(project) < 0,
        scenes.length > 0 && scenes.every(hasSound),
        !!project.isMade,
    ];
}

export function nextStage(project: Project): number {
    // They may have skipped a voice on purpose.
    if (project.isMade) return STAGES.length - 1;
    const stage = stagesDone(project).indexOf(false);
    return stage < 0 ? STAGES.length - 1 : stage;
}

export type StageLink = { path: string[] } | { problem: string };

/** Where a stage opens: at the first thing left to do in it. */
export function stageLink(project: Project, stage: number): StageLink {
    const { answers, scenes } = project;
    const base = [HOME, project.id];
    if (stage === 0) return { path: [...base, 'ideas'] };
    if (!project.ideaId) return { problem: 'Choose a topic first.' };
    if (stage === 1) {
        // Before the first answer they see how a topic becomes a story.
        const isNew = QUESTIONS.every(({ key }) => !answers[key]?.trim());
        if (isNew && !project.layoutId) return { path: [...base, 'begin'] };
        const question = QUESTIONS.findIndex(
            ({ key }) => !answers[key]?.trim()
        );
        if (question < 0 && !project.layoutId) {
            return { path: [...base, 'layout'] };
        }
        return { path: [...base, 'plan', `${Math.max(0, question) + 1}`] };
    }
    if (!scenes.length) {
        return {
            problem: 'Answer the four questions and choose a layout first.',
        };
    }
    if (stage === 2) return { path: [...base, 'film'] };
    if (stage === 3) {
        const silent = scenes.findIndex((scene) => !hasSound(scene));
        return { path: [...base, 'voice', `${Math.max(0, silent) + 1}`] };
    }
    return { path: [...base, 'finish'] };
}

export function mediaKeys({ scenes, music }: Project): string[] {
    return [
        music?.key,
        ...scenes.flatMap((s) => [s.clip?.key, s.voice?.key]),
    ].filter((key): key is string => !!key);
}

/** About 150 words a minute, an easy speaking speed. */
export function secondsToSay(words: string): number {
    const count = words.trim().split(/\s+/).filter(Boolean).length;
    return count ? Math.max(1, Math.round(count / 2.5)) : 0;
}

const sceneFor = (scene: LayoutScene, answers: Answers): Scene => ({
    name: scene.name,
    seconds: scene.seconds,
    shot: scene.shot,
    hint: scene.hint,
    live: !!scene.live,
    say: (scene.from && answers[scene.from]) || '',
});

export function scenesFor(layoutId: string, answers: Answers): Scene[] {
    return (layoutOf(layoutId)?.scenes ?? []).map((scene) =>
        sceneFor(scene, answers)
    );
}

/** A new answer reaches its scenes, unless they were reworded or recorded. */
export function withAnswer(
    project: Project,
    key: AnswerKey,
    answer: string
): Project {
    const before = project.answers[key] ?? '';
    const planned = layoutOf(project.layoutId)?.scenes ?? [];
    return {
        ...project,
        answers: { ...project.answers, [key]: answer },
        scenes: project.scenes.map((scene, index) =>
            planned[index]?.from === key &&
            !scene.voice &&
            // Already said on camera, so the words have to match the clip.
            !(scene.live && scene.clip) &&
            scene.say === before
                ? { ...scene, say: answer }
                : scene
        ),
    };
}

export interface LayoutChange {
    project: Project;
    /** Work with no place in the new layout, such as "the clip in “Open”". */
    lost: string[];
    /** Whether a clip landed in a scene it wasn't made for. */
    hasMovedClips: boolean;
}

/**
 * Clips and voices go to the scene that tells the same part of the story.
 * Leftover ones fill the scenes still empty, so nothing is dropped unsaid.
 */
export function withLayout(project: Project, layoutId: string): LayoutChange {
    const { answers } = project;
    const planned = layoutOf(layoutId)?.scenes ?? [];
    const before = layoutOf(project.layoutId)?.scenes ?? [];
    const old = project.scenes.map((scene, index) => {
        const from = before[index]?.from;
        const hasOwnWords =
            !!scene.say.trim() && scene.say !== ((from && answers[from]) || '');
        return { scene, from, hasOwnWords };
    });
    const scenes: (Scene | undefined)[] = planned.map(() => undefined);
    const place = (
        isMatch: (from: (typeof old)[number], to: LayoutScene) => boolean
    ) =>
        planned.forEach((to, index) => {
            if (scenes[index]) return;
            const found = old.findIndex((from) => isMatch(from, to));
            if (found < 0) return;
            const [{ scene }] = old.splice(found, 1);
            const fresh = sceneFor(to, answers);
            const isRecorded = !!scene.clip || !!scene.voice;
            scenes[index] = {
                ...fresh,
                say: scene.say || fresh.say,
                live: isRecorded ? scene.live : fresh.live,
                isClipMuted: scene.isClipMuted,
                clip: scene.clip,
                voice: scene.voice,
                effect: scene.effect,
            };
        });
    place(({ from }, to) => !!from && from === to.from);
    place(({ from, scene }, to) => !from && !to.from && scene.shot === to.shot);

    const lost: string[] = [];
    let hasMovedClips = false;
    for (const { scene, hasOwnWords } of old) {
        const hasWords = !!scene.voice || hasOwnWords;
        if (!scene.clip && !hasWords) continue;
        const silent = planned.findIndex((to, k) => !scenes[k] && !to.from);
        const open = planned.findIndex((_, k) => !scenes[k]);
        const empty = scenes.findIndex((to) => to && !to.clip);
        const index = [silent, open, empty].find((k) => k >= 0) ?? -1;
        const fresh =
            scenes[index] ??
            (planned[index] && sceneFor(planned[index], answers));
        const takesWords = !!fresh && index === silent;
        if (scene.clip && !fresh) lost.push(`the clip in “${scene.name}”`);
        if (hasWords && !takesWords) {
            lost.push(
                `${scene.voice ? 'your voice' : 'your words'} in “${scene.name}”`
            );
        }
        if (!fresh || (!scene.clip && !takesWords)) continue;
        scenes[index] = {
            ...fresh,
            clip: scene.clip,
            live: scene.live && !fresh.voice,
            isClipMuted: scene.isClipMuted,
            effect: scene.effect,
            ...(takesWords && hasWords
                ? { say: scene.say, voice: scene.voice }
                : {}),
        };
        hasMovedClips ||= !!scene.clip;
    }
    return {
        project: {
            ...project,
            layoutId,
            scenes: fitted(
                planned.map((to, k) => scenes[k] ?? sceneFor(to, answers))
            ),
        },
        lost,
        hasMovedClips,
    };
}

/** Gives recorded voices the time they need, taken from the roomiest scenes. */
function fitted(scenes: Scene[]): Scene[] {
    const least = scenes.map(({ voice, live }) =>
        Math.max(
            MIN_SCENE_SECONDS,
            voice && !live ? Math.ceil(voice.duration - 0.2) : 0
        )
    );
    const seconds = scenes.map((scene, k) => Math.max(scene.seconds, least[k]));
    const sum = () => seconds.reduce((total, s) => total + s, CARD_SECONDS);
    while (sum() > MAX_SECONDS) {
        const spare = seconds.map((s, k) => s - least[k]);
        const roomiest = spare.indexOf(Math.max(...spare));
        if (spare[roomiest] <= 0) break;
        seconds[roomiest]--;
    }
    return scenes.map((scene, k) => withSeconds(scene, seconds[k]));
}

/** Set when a scene is too short for the voice recorded for it. */
export function voiceWarning({ voice, live, seconds }: Scene): string {
    return voice && !live && voice.duration > seconds + 0.5
        ? `Your voice recording is ${Math.round(voice.duration)} seconds long, so only the first ${seconds} seconds will play in this scene.`
        : '';
}

export function withSeconds(scene: Scene, seconds: number): Scene {
    const { clip } = scene;
    if (clip?.kind !== 'video') return { ...scene, seconds };
    const latest = Math.max(0, clip.duration - seconds);
    return {
        ...scene,
        seconds,
        clip: { ...clip, start: Math.min(clip.start, latest) },
    };
}
