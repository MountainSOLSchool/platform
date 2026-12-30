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

/** Its drawing is `assets/slingshot/ideas/<id>.svg`. */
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

export interface VideoClip {
    kind: 'video';
    /** Where the recording is saved on this phone. */
    key: string;
    duration: number;
    /** Where the used part starts, in seconds. */
    start: number;
    /** A small picture of it, as a data URL. */
    poster: string;
}

export type Clip = PhotoClip | VideoClip;

export interface Voice {
    key: string;
    duration: number;
}

export interface Scene {
    name: string;
    seconds: number;
    shot: ShotKind;
    hint: string;
    say: string;
    live: boolean;
    clip?: Clip;
    voice?: Voice;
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
    /** Boxes ticked by the student: the judges' questions, `consent` and `parent`. */
    checks: Record<string, boolean>;
    /** Whether the video was made since the last change. */
    isMade?: boolean;
}

/** Everything in the video, including the Mountain SOL card, fits in this. */
export const MAX_SECONDS = 60;
export const CARD_SECONDS = 3;
export const MAX_FILE_BYTES = 200_000_000;
