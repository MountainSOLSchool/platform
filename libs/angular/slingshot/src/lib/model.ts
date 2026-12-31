export type TopicId = 'nature' | 'ocean' | 'waste' | 'climate' | 'air';

/** One of the five Slingshot Challenge areas. */
export interface Topic {
    id: TopicId;
    name: string;
    color: string;
}

export interface LearningVideo {
    youtubeId: string;
    title: string;
    by: string;
    /** Length in seconds, shown before anyone presses play. */
    seconds: number;
}

/** Someone in or near West Virginia who shows why a topic is on the list. */
export interface Neighbor {
    /**
     * Mountain SOL's own students, people working on it, people arguing about
     * it in public, or other students who took it on.
     */
    kind: 'ours' | 'working' | 'talking' | 'teens';
    /** A group, or an adult in their public role. Never a student's name. */
    who: string;
    place: string;
    does: string;
    /** When the source says it happened, if it says. */
    year?: number;
    source: { name: string; url: string };
}

/** Its picture is in `assets/slingshot/ideas/`, and who took it in `content/idea-photos.ts`. */
export interface Idea {
    id: string;
    topic: TopicId;
    name: string;
    /** One or two short sentences that are true, with the reason to care. */
    fact: string;
    /** Where the fact comes from. */
    source: { name: string; url: string };
    /** Things to go and look at, as questions. */
    look: string[];
    /** Things people could do. */
    fixes: string[];
    videos: LearningVideo[];
}

export type AnswerKey = 'problem' | 'why' | 'fix' | 'act';
export type Answers = Partial<Record<AnswerKey, string>>;
export type ShotKind = 'wide' | 'medium' | 'close' | 'hands' | 'over';

export interface LayoutScene {
    name: string;
    seconds: number;
    shot: ShotKind;
    hint: string;
    /** The answer that starts this scene's words. */
    from?: AnswerKey;
    /** The student talks in the clip itself, so it needs no recorded voice. */
    live?: boolean;
}

export interface VideoLayout {
    id: string;
    name: string;
    about: string;
    scenes: LayoutScene[];
}

/** A still picture that slowly moves. `key` is a saved photo, `src` a supplied one. */
export interface PhotoClip {
    kind: 'photo';
    src?: string;
    key?: string;
    credit?: string;
}

/** When each word is heard, in seconds from the start of the recording. */
export interface SpokenWords {
    /** The words these times are for. They're out of date once the script differs. */
    text: string;
    /** Start and end of each word of `text`, split at spaces. */
    times: [number, number][];
}

export interface VideoClip {
    kind: 'video';
    /** Where the recording is saved on this phone. */
    key: string;
    duration: number;
    /** Where the used part starts, in seconds. */
    start: number;
    /** A small picture of it, as a data URL. */
    poster: string;
    /** Who filmed it, when it's one of our free clips. */
    credit?: string;
    /** Still to do: choosing the part to use and what is heard from it. */
    needsReview?: boolean;
    spoken?: SpokenWords;
}

export type Clip = PhotoClip | VideoClip;

export interface Voice {
    key: string;
    duration: number;
    spoken?: SpokenWords;
}

/** A song from our list (`trackId`), or a file from the student's phone. */
export interface Music {
    trackId?: string;
    /** Where it is saved on this phone. Only the start of a song, if listed. */
    key?: string;
    name: string;
    /** Of what is saved, in seconds. */
    duration: number;
    /** For the credit in the video, which a listed song's license asks for. */
    artist?: string;
    license?: string;
}

export type LevelKind = 'voice' | 'clip' | 'music';
/** 1 is what the automatic mix chose, 0 is silent and 2 is the loudest. */
export type Levels = Record<LevelKind, number>;

export interface CaptionStyle {
    /** An id from `CAPTION_FONTS`. */
    font: string;
    /** The middle of the caption, as a part of the width and of the height. */
    x: number;
    y: number;
    /** In degrees, clockwise. */
    tilt: number;
}

/** A place in the frame, as a part of its width and of its height. */
export interface Place {
    x: number;
    y: number;
}

export type EffectId =
    'eyes' | 'talk' | 'face' | 'zoom' | 'star' | 'wait' | 'find' | 'dance';

export interface SceneEffect {
    id: EffectId;
    points: Place[];
    /** 1 is the usual size. */
    size: number;
    /** The student's own words, for an effect that shows some. */
    text?: string;
}

export type CutId =
    'whip' | 'thru' | 'spin' | 'blink' | 'iris' | 'rip' | 'drop' | 'strips';

export interface Scene {
    name: string;
    seconds: number;
    shot: ShotKind;
    hint: string;
    say: string;
    live: boolean;
    /** Leaves out the clip's own sound. */
    isClipMuted?: boolean;
    clip?: Clip;
    voice?: Voice;
    effect?: SceneEffect;
    /** How it changes to the next scene, when it doesn't just stop. */
    cut?: CutId;
}

export interface Project {
    id: string;
    isExample?: boolean;
    title: string;
    /** An idea's id, or 'own'. */
    ideaId: string;
    answers: Answers;
    layoutId: string;
    scenes: Scene[];
    captions: boolean;
    captionStyle?: CaptionStyle;
    music?: Music;
    levels?: Levels;
    /** Effects are seen but not heard. */
    isEffectMuted?: boolean;
    /** Boxes ticked by the student: the judges' questions, `consent` and `parent`. */
    checks: Record<string, boolean>;
    /** Whether the video was made since the last change. */
    isMade?: boolean;
}

/** Everything in the video, including the Mountain SOL card, fits in this. */
export const MAX_SECONDS = 60;
export const CARD_SECONDS = 3;
export const EVEN_LEVELS: Levels = { voice: 1, clip: 1, music: 1 };
export const MAX_FILE_BYTES = 200_000_000;
