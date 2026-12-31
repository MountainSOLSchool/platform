import {
    EVEN_LEVELS,
    type LevelKind,
    type Project,
    type Scene,
} from '../model';
import { cutKindOf, effectKindOf } from '../content/effects';
import { effectSoundKey, effectSoundSeconds } from './effect-sounds';
import { limitPeaks, type Loudness, SAMPLE_RATE } from './loudness';
import { sceneStart, totalSeconds } from './time';

/** Where each sound ends up, in LUFS. Phones' own videos are about as loud. */
const VOICE = -15;
const CLIP_ALONE = -20;
const CLIP_BETWEEN_VOICES = -22;
const MUSIC_ALONE = -15;
const MUSIC_WITH_CLIPS = -19;
const MUSIC_BETWEEN_VOICES = -21;
const EFFECT = -18;
/** How far below whoever is talking. */
const CLIP_UNDER_VOICE = 19;
const MUSIC_UNDER_VOICE = 16;
const EFFECT_UNDER_VOICE = 8;

/** Turning up a recording turns up its hiss, so a noisy one gets less. */
const MOST_BOOST = 24;
const LEAST_BOOST = 6;
const CLEAN_ABOVE_FLOOR = 20;
const NOISE_ABOVE_FLOOR = 5;

/** Music goes down before a sentence begins and comes back after a while. */
const DUCK = { early: 0.1, down: 0.5, late: 0.3, up: 1.2 };
/** In shorter pauses it stays down, or it would keep going up and down. */
const SHORT_PAUSE = 3.5;
/** Talking this long before or after the played part still matters in it. */
const REACH = SHORT_PAUSE + DUCK.late + DUCK.up;

const FADES = { fadeIn: 0.03, fadeOut: 0.08 };
const MUSIC_FADES = { fadeIn: 0.8, fadeOut: 2.6 };
const LOOP_OVERLAP = 1.5;
const SHORTEST_LOOP = 8;
/** Leaves some room at the top, as packing the sound can add a little. */
const CEILING = 10 ** (-1.5 / 20);
const CURVE_STEP = 0.01;

/** What `sceneName` says for music that is missing. */
export const MUSIC_PLACE = 'Music';

/** One recording's place in the sound track. */
export interface SoundPart {
    kind: LevelKind;
    key: string;
    /** Where the used part starts in the recording, in seconds. */
    from: number;
    /**
     * When it begins, in seconds after the start of the track. Below 0 when it
     * began before the played part, so a scene sounds as it does in the video.
     */
    at: number;
    seconds: number;
    /** How loud it should be, in LUFS. */
    target: number;
    /** How far it goes below someone talking. */
    under?: number;
    /** What the student set. 1 leaves it at the target. */
    level: number;
    /** The video makes no sense without it: a voice, or the student talking. */
    isNeeded: boolean;
    sceneName: string;
    /** Of the whole recording, for music. */
    duration?: number;
}

export interface LoadedSound {
    samples: Float32Array;
    /** The moment of the recording at which the samples begin, in seconds. */
    begins: number;
    /** Only the part that is needed now was opened. */
    isExcerpt?: boolean;
}

export interface MeasuredPart {
    part: SoundPart;
    loudness: Loudness;
    /** Left out when it can't be heard but its talking matters. */
    sound?: LoadedSound;
}

type Sound = Pick<
    SoundPart,
    'kind' | 'key' | 'from' | 'seconds' | 'isNeeded' | 'sceneName'
>;

function soundsOf(scene: Scene): Sound[] {
    const { clip, voice, seconds, name: sceneName } = scene;
    const isTalking = scene.live && clip?.kind === 'video';
    const sounds: Sound[] = [];
    if (clip?.kind === 'video' && (isTalking || !scene.isClipMuted)) {
        sounds.push({
            kind: isTalking ? 'voice' : 'clip',
            key: clip.key,
            from: clip.start,
            seconds: Math.min(seconds, clip.duration - clip.start),
            isNeeded: isTalking,
            sceneName,
        });
    }
    if (voice && !isTalking) {
        sounds.push({
            kind: 'voice',
            key: voice.key,
            from: 0,
            seconds: Math.min(seconds, voice.duration),
            isNeeded: true,
            sceneName,
        });
    }
    return sounds;
}

/** The sounds of effects, and of changes that are seen from `from` on. */
function effectSounds(project: Project, from: number): SoundPart[] {
    const { scenes, isEffectMuted } = project;
    if (isEffectMuted) return [];
    return scenes.flatMap(({ effect, cut, clip, seconds, name }, index) => {
        const start = sceneStart(project, index);
        const end = start + seconds;
        const hasNext = index < scenes.length - 1;
        const cues = [
            ...(clip ? (effectKindOf(effect?.id)?.cues ?? []) : []).map(
                ([at, sound]) => ({ at: start + at, sound })
            ),
            ...((hasNext && end > from && cutKindOf(cut)?.cues) || []).map(
                ([at, sound]) => ({ at: end + at, sound })
            ),
        ];
        return cues.map(({ at, sound }): SoundPart => ({
            kind: 'clip',
            key: effectSoundKey(sound),
            from: 0,
            at,
            seconds: effectSoundSeconds(sound),
            target: EFFECT,
            under: EFFECT_UNDER_VOICE,
            level: 1,
            isNeeded: false,
            sceneName: name,
        }));
    });
}

/** Whether there is anything of each kind to turn up or down. */
export function soundKinds(project: Project): Record<LevelKind, boolean> {
    const kinds = project.scenes.flatMap(soundsOf).map(({ kind }) => kind);
    return {
        voice: kinds.includes('voice'),
        clip: kinds.includes('clip'),
        music: !!project.music,
    };
}

/**
 * What is heard between two moments of the video. Everything that changes the
 * sound is in here, so the same plan always sounds the same.
 */
export function planSound(
    project: Project,
    from = 0,
    to = totalSeconds(project)
): SoundPart[] {
    const { scenes, music } = project;
    const levels = project.levels ?? EVEN_LEVELS;
    const sounds = scenes
        .flatMap((scene, index) =>
            soundsOf(scene).map((sound) => ({
                ...sound,
                at: sceneStart(project, index),
            }))
        )
        .filter(({ kind, seconds }) => levels[kind] > 0 && seconds > 0);
    const has = (kind: LevelKind) =>
        sounds.some((sound) => sound.kind === kind);
    const hasMusic = !!music?.key && levels.music > 0;
    const targets: Record<LevelKind, number> = {
        voice: VOICE,
        clip: has('voice') || hasMusic ? CLIP_BETWEEN_VOICES : CLIP_ALONE,
        music: has('voice')
            ? MUSIC_BETWEEN_VOICES
            : has('clip')
              ? MUSIC_WITH_CLIPS
              : MUSIC_ALONE,
    };
    const parts: SoundPart[] = sounds.map((sound) => ({
        ...sound,
        target: targets[sound.kind],
        level: levels[sound.kind],
        ...(sound.kind === 'clip' ? { under: CLIP_UNDER_VOICE } : {}),
    }));
    parts.push(...effectSounds(project, from));
    if (music?.key && hasMusic) {
        parts.push({
            kind: 'music',
            key: music.key,
            from: 0,
            at: 0,
            seconds: totalSeconds(project),
            target: targets.music,
            under: MUSIC_UNDER_VOICE,
            level: levels.music,
            isNeeded: true,
            sceneName: MUSIC_PLACE,
            duration: music.duration,
        });
    }
    return parts.flatMap((part) => {
        const end = part.at + part.seconds;
        const isHeard = end > from && part.at < to;
        const matters =
            part.kind === 'voice' && end > from - REACH && part.at < to + REACH;
        return isHeard || matters
            ? [
                  {
                      ...part,
                      at: part.at - from,
                      isNeeded: part.isNeeded && isHeard,
                  },
              ]
            : [];
    });
}

const toGain = (decibels: number) => 10 ** (decibels / 20);

/** Even steps for the ear, from silent to clearly louder than automatic. */
export function levelGain({
    kind,
    level,
}: Pick<SoundPart, 'kind' | 'level'>): number {
    if (level <= 1) return level * level;
    return toGain((level - 1) * (kind === 'voice' ? 6 : 12));
}

/** In decibels, before the student's own setting. */
export function automaticGain(
    { kind, target }: Pick<SoundPart, 'kind' | 'target'>,
    { lufs, floor }: Pick<Loudness, 'lufs' | 'floor'>
): number {
    if (lufs === -Infinity) return 0;
    const cleanness =
        (lufs - floor - NOISE_ABOVE_FLOOR) /
        (CLEAN_ABOVE_FLOOR - NOISE_ABOVE_FLOOR);
    // Music can be as steady as hiss without being hiss.
    const share = kind === 'music' ? 1 : Math.min(1, Math.max(0, cleanness));
    const most = LEAST_BOOST + (MOST_BOOST - LEAST_BOOST) * share;
    return Math.min(most, target - lufs);
}

interface Talking {
    start: number;
    end: number;
    lufs: number;
}

/** When someone talks, with short pauses counted in. */
function talkingIn(parts: MeasuredPart[]): Talking[] {
    const all = parts
        .filter(({ part }) => part.kind === 'voice')
        .flatMap(({ part, loudness }) =>
            loudness.active.map(([start, end]) => ({
                start: part.at + start,
                end: part.at + end,
                lufs: loudness.lufs + automaticGain(part, loudness),
            }))
        )
        .sort((a, b) => a.start - b.start);
    return all.map((talking, i) => {
        const next = all[i + 1]?.start ?? Infinity;
        return next - talking.end < SHORT_PAUSE
            ? { ...talking, end: Math.max(talking.end, next) }
            : talking;
    });
}

const smooth = (x: number) => {
    const share = Math.min(1, Math.max(0, x));
    return share * share * (3 - 2 * share);
};

/** From 0, when nobody talks, to 1. */
function duckedAt(t: number, { start, end }: Talking): number {
    const { early, down, late, up } = DUCK;
    return Math.min(
        smooth((t - (start - early - down)) / down),
        smooth((end + late + up - t) / up)
    );
}

/** The volume every 10 ms, going down for whoever talks. */
function volumeCurve(
    { part, loudness }: MeasuredPart,
    talking: Talking[],
    seconds: number
): Float32Array {
    const automatic = automaticGain(part, loudness);
    const gain = toGain(automatic) * levelGain(part);
    const curve = new Float32Array(Math.ceil(seconds / CURVE_STEP) + 2);
    const { under } = part;
    if (under === undefined) return curve.fill(gain);
    const changes = talking
        .map((person) => ({
            person,
            change: person.lufs - under - (loudness.lufs + automatic),
        }))
        .filter(({ change }) => change < 0);
    return curve.map((_, i) => {
        const change = changes.reduce(
            (least, { person, change }) =>
                Math.min(least, change * duckedAt(i * CURVE_STEP, person)),
            0
        );
        return gain * toGain(change);
    });
}

/** One time a recording is played. Music that is too short is played again. */
interface Pass {
    /** In seconds after the start of the track. */
    at: number;
    seconds: number;
    fadeIn: number;
    fadeOut: number;
}

export function passesOf({
    kind,
    at,
    seconds,
    duration = seconds,
}: Pick<SoundPart, 'kind' | 'at' | 'seconds' | 'duration'>): Pass[] {
    if (kind !== 'music') return [{ at, seconds, ...FADES }];
    if (duration >= seconds || duration < SHORTEST_LOOP) {
        return [{ at, seconds: Math.min(duration, seconds), ...MUSIC_FADES }];
    }
    const passes: Pass[] = [];
    let start = 0;
    for (; start + duration < seconds; start += duration - LOOP_OVERLAP) {
        passes.push({
            at: at + start,
            seconds: duration,
            fadeIn: LOOP_OVERLAP,
            fadeOut: LOOP_OVERLAP,
        });
    }
    passes.push({
        at: at + start,
        seconds: seconds - start,
        fadeIn: LOOP_OVERLAP,
        fadeOut: MUSIC_FADES.fadeOut,
    });
    passes[0].fadeIn = MUSIC_FADES.fadeIn;
    return passes;
}

/** Two sounds that swap places this way stay equally loud together. */
const quarterWave = (x: number) =>
    Math.sin((Math.min(1, Math.max(0, x)) * Math.PI) / 2);

function addPass(
    mix: Float32Array,
    { samples, begins, isExcerpt }: LoadedSound,
    from: number,
    { at, seconds, fadeIn, fadeOut }: Pass,
    curve: Float32Array
): void {
    // From a place in the mix to the same moment in the recording.
    const shift = Math.round((from - begins - at) * SAMPLE_RATE);
    const planned = at + seconds;
    // A recording can turn out shorter than it said, and has to end softly.
    const stop = isExcerpt
        ? planned
        : Math.min(planned, (samples.length - shift) / SAMPLE_RATE);
    const first = Math.max(0, Math.round(at * SAMPLE_RATE), -shift);
    const end = Math.min(
        mix.length,
        Math.round(stop * SAMPLE_RATE),
        samples.length - shift
    );
    const rise = Math.min(fadeIn, (stop - at) / 2);
    const fall = Math.min(fadeOut, (stop - at) / 2);
    const perStep = SAMPLE_RATE * CURVE_STEP;
    for (let i = first; i < end; i++) {
        const t = i / SAMPLE_RATE;
        const step = Math.floor(i / perStep);
        let volume =
            curve[step] +
            (curve[step + 1] - curve[step]) * (i / perStep - step);
        if (t < at + rise) volume *= quarterWave((t - at) / rise);
        if (t > stop - fall) volume *= quarterWave((stop - t) / fall);
        mix[i] += samples[i + shift] * volume;
    }
}

/** The finished sound. Mono, as phones record that way. */
export function mixSound(
    parts: MeasuredPart[],
    seconds: number
): Float32Array<ArrayBuffer> {
    const mix = new Float32Array(
        Math.max(1, Math.floor(seconds * SAMPLE_RATE))
    );
    const talking = talkingIn(parts);
    for (const measured of parts) {
        const { sound, part } = measured;
        if (!sound) continue;
        const curve = volumeCurve(measured, talking, seconds);
        for (const pass of passesOf(part)) {
            addPass(mix, sound, part.from, pass, curve);
        }
    }
    limitPeaks(mix, CEILING);
    return mix;
}
