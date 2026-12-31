import type { Project, VideoClip, Voice } from '../model';
import { CARD_SECONDS, MAX_SECONDS } from '../model';
import { LAYOUTS } from '../content/layouts';
import {
    blankProject,
    clipFit,
    clipSoundOf,
    daysUntilDue,
    exampleProject,
    mediaKeys,
    nextStage,
    nextToFilm,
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
            const kept = new Set(mediaKeys(project));
            const gone = mediaKeys(before).filter((key) => !kept.has(key));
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
        expect(mediaKeys(project)).toEqual(['turn']);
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

describe('clips waiting for their choices', () => {
    const waiting = () => {
        const project = recorded('fix');
        project.scenes[2].clip = { ...clip('new'), needsReview: true };
        return project;
    };

    it('keeps Film open until they are made', () => {
        const project = waiting();
        expect(stagesDone(project)[2]).toBe(false);
        expect(nextStage(project)).toBe(2);
        project.scenes[2].clip = { ...clip('new'), needsReview: false };
        expect(stagesDone(project)[2]).toBe(true);
    });

    it('counts clips from before there were choices as done', () => {
        expect(stagesDone(recorded('fix'))[2]).toBe(true);
        expect(nextToFilm(recorded('fix'))).toBe(-1);
    });

    it('goes to them before scenes that aren’t filmed', () => {
        const project = waiting();
        project.scenes[0].clip = undefined;
        expect(nextToFilm(project)).toBe(2);
        project.scenes[2].clip = clip('new');
        expect(nextToFilm(project)).toBe(0);
    });

    it('stay so in another layout', () => {
        const { project } = withLayout(waiting(), 'before');
        expect(
            project.scenes.find((scene) => scene.clip?.key === 'new')?.clip
        ).toMatchObject({ needsReview: true });
    });
});

it.each(LAYOUTS.map(({ id }) => id))(
    'keeps a clip without its sound in the %s layout',
    (layoutId) => {
        const before = recorded('fix');
        before.scenes.forEach((scene, k) => (scene.isClipMuted = k % 2 === 0));
        const { project } = withLayout(before, layoutId);
        for (const { clip: moved, isClipMuted } of project.scenes) {
            const was = before.scenes.find((s) => s.clip?.key === moved?.key);
            if (moved) expect(isClipMuted).toBe(was?.isClipMuted);
        }
    }
);

it('compares a clip with its scene', () => {
    expect(clipFit(clip('a', 8.2), 6)).toBe('longer');
    expect(clipFit(clip('a', 6.2), 6)).toBe('same');
    expect(clipFit(clip('a', 5.6), 6)).toBe('same');
    expect(clipFit(clip('a', 5.2), 6)).toBe('shorter');
});

it('knows what is heard from a clip', () => {
    const [scene] = scenesFor('fix', {});
    expect(clipSoundOf(scene)).toBe('background');
    expect(clipSoundOf({ ...scene, isClipMuted: true })).toBe('none');
    expect(clipSoundOf({ ...scene, live: true })).toBe('talking');
});

it('shows how a topic becomes a story until the first answer', () => {
    const project = { ...blankProject('p'), ideaId: 'bats' };
    expect(stageLink(project, 1)).toEqual({
        path: ['/slingshot', 'p', 'begin'],
    });
    const begun = withAnswer(project, 'problem', 'Our cave is empty.');
    expect(stageLink(begun, 1)).toEqual({
        path: ['/slingshot', 'p', 'plan', '2'],
    });
    const planned = { ...project, layoutId: 'fix' };
    expect(stageLink(planned, 1)).toEqual({
        path: ['/slingshot', 'p', 'plan', '1'],
    });
});
