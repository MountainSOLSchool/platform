import type { Project, VideoClip, Voice } from '../model';
import { CARD_SECONDS, MAX_SECONDS } from '../model';
import { LAYOUTS } from '../content/layouts';
import {
    blankProject,
    daysUntilDue,
    exampleProject,
    mediaKeys,
    nextStage,
    scenesFor,
    secondsToSay,
    stageLink,
    stagesDone,
    voiceWarning,
    withAnswer,
    withLayout,
    withSeconds,
} from './project';

const answers = {
    problem: 'The creek is brown.',
    why: 'I swim there.',
    fix: 'Plant trees.',
    act: 'Come help.',
};

const clip = (key: string, duration = 20): VideoClip => ({
    kind: 'video',
    key,
    duration,
    start: 0,
    poster: '',
});
const voice = (key: string, duration = 5): Voice => ({ key, duration });

function planned(layoutId: string): Project {
    return {
        ...blankProject('a'),
        ideaId: 'bank',
        answers,
        layoutId,
        scenes: scenesFor(layoutId, answers),
    };
}

function recorded(layoutId: string): Project {
    const project = planned(layoutId);
    return {
        ...project,
        scenes: project.scenes.map((scene, k) => ({
            ...scene,
            clip: clip(`clip${k}`),
            voice: scene.live ? undefined : voice(`voice${k}`),
        })),
    };
}

const byWords = (project: Project, say: string) =>
    project.scenes.find((scene) => scene.say === say);

describe('days left', () => {
    it('counts whole days, whatever the time', () => {
        expect(daysUntilDue(new Date(2027, 1, 4, 23, 59))).toBe(1);
        expect(daysUntilDue(new Date(2027, 1, 5, 8))).toBe(0);
        expect(daysUntilDue(new Date(2026, 11, 30, 12))).toBe(37);
    });

    it('has none after the deadline', () => {
        expect(daysUntilDue(new Date(2027, 1, 6))).toBeUndefined();
    });
});

describe('stages', () => {
    it('starts with the idea and asks for it first', () => {
        const project = blankProject('a');
        expect(nextStage(project)).toBe(0);
        expect(stageLink(project, 2)).toEqual({
            problem: 'Choose a topic first.',
        });
    });

    it('opens planning at the first question left', () => {
        const project = {
            ...blankProject('a'),
            ideaId: 'own',
            answers: { problem: 'x', why: ' ' },
        };
        expect(stageLink(project, 1)).toEqual({
            path: ['/slingshot', 'a', 'plan', '2'],
        });
    });

    it('counts a scene with talking in it as having a voice', () => {
        const project = planned('talk');
        expect(stagesDone(project)).toEqual([true, true, false, true, false]);
    });

    it('has a half finished example', () => {
        expect(nextStage(exampleProject())).toBe(2);
    });
});

describe('changing an answer', () => {
    it('changes the words of its scene', () => {
        const project = withAnswer(planned('fix'), 'problem', 'New words');
        expect(project.scenes[1].say).toBe('New words');
    });

    it('leaves recorded and reworded scenes alone', () => {
        const project = planned('fix');
        project.scenes[1].voice = voice('v');
        project.scenes[2].say = 'My own version';
        const after = withAnswer(
            withAnswer(project, 'problem', 'New'),
            'why',
            'New'
        );
        expect(after.scenes[1].say).toBe(answers.problem);
        expect(after.scenes[2].say).toBe('My own version');
    });
});

it('leaves the words of a clip filmed talking alone', () => {
    const project = planned('talk');
    project.scenes[1].clip = clip('talking');
    const after = withAnswer(project, 'problem', 'New words');
    expect(after.scenes[1].say).toBe(answers.problem);
    expect(after.answers.problem).toBe('New words');
});

it('warns when a scene is shorter than its voice', () => {
    const [scene] = planned('fix').scenes;
    const voiced = { ...scene, voice: voice('v', 6) };
    expect(voiceWarning(voiced)).toBe('');
    expect(voiceWarning(withSeconds(voiced, 4))).toContain('first 4 seconds');
    expect(voiceWarning({ ...voiced, seconds: 4, live: true })).toBe('');
});

describe('changing the layout', () => {
    it('moves clips and voices to the scene with the same words', () => {
        const { project, lost } = withLayout(recorded('fix'), 'before');
        expect(byWords(project, answers.problem)).toMatchObject({
            clip: { key: 'clip1' },
            voice: { key: 'voice1' },
        });
        expect(byWords(project, answers.act)).toMatchObject({
            clip: { key: 'clip4' },
            voice: { key: 'voice4' },
        });
        expect(lost).toEqual([]);
    });

    it.each(LAYOUTS.flatMap((a) => LAYOUTS.map((b) => [a.id, b.id])))(
        'keeps every recording or names it, from %s to %s',
        (from, to) => {
            const before = recorded(from);
            const { project, lost } = withLayout(before, to);
            const kept = new Set(mediaKeys(project.scenes));
            const gone = mediaKeys(before.scenes).filter(
                (key) => !kept.has(key)
            );
            expect(lost).toHaveLength(gone.length);
        }
    );

    it('names the clip that has no place left', () => {
        const { lost } = withLayout(recorded('fix'), 'talk');
        expect(lost).toEqual([
            'the clip in “What people can do”',
            'your voice in “What people can do”',
        ]);
    });

    it('says when a clip moved to a different kind of scene', () => {
        const before = planned('fix');
        before.scenes[4].clip = clip('turn');
        const { project, lost, hasMovedClips } = withLayout(before, 'talk');
        expect(lost).toEqual([]);
        expect(hasMovedClips).toBe(true);
        expect(mediaKeys(project.scenes)).toEqual(['turn']);
        expect(project.scenes[0].say).toBe('');
    });

    it('gives long voices room and stays within the minute', () => {
        const before = planned('fix');
        before.scenes[1].voice = voice('long', 14);
        const { project } = withLayout(before, 'before');
        expect(project.scenes[0].seconds).toBeGreaterThanOrEqual(14);
        const total = project.scenes.reduce((sum, s) => sum + s.seconds, 0);
        expect(total + CARD_SECONDS).toBeLessThanOrEqual(MAX_SECONDS);
    });
});

it('keeps the used part inside the clip when a scene gets longer', () => {
    const [scene] = planned('fix').scenes;
    const trimmed = { ...scene, clip: { ...clip('a', 10), start: 4 } };
    expect(withSeconds(trimmed, 8).clip).toMatchObject({ start: 2 });
});

it('guesses how long words take', () => {
    expect(secondsToSay('  ')).toBe(0);
    expect(secondsToSay('one')).toBe(1);
    expect(secondsToSay('word '.repeat(25))).toBe(10);
});
