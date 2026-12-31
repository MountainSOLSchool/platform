import {
    CAPTION_AREA,
    CAPTION_FONTS,
    DEFAULT_CAPTION_STYLE,
    MAX_TILT,
} from '../content/caption-fonts';
import { cutKindOf, effectKindOf, SIZES } from '../content/effects';
import { FOOTAGE } from '../content/footage';
import { layoutOf } from '../content/layouts';
import { ideaOf } from '../content/ideas';
import {
    type Answers,
    type CaptionStyle,
    CARD_SECONDS,
    type Clip,
    type Levels,
    MAX_SECONDS,
    type Music,
    type Project,
    type Scene,
    type SceneEffect,
    type SpokenWords,
    type Voice,
} from '../model';
import { UnreadableFileError } from './errors';
import { deleteMedia, loadMedia, saveMedia } from './storage';
import { packZip, readZip, type ZipEntry } from './zip';

const DRAFT = 'draft.json';
const VERSION = 1;
const ANSWERS = ['problem', 'why', 'fix', 'act'] as const;
const PICTURE = /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/;
const MEDIA_TYPE = /^(audio|image|video)\/[\w.+-]+$/;

interface DraftFile {
    version: number;
    project: Project;
    /** The kind of each recording, by its file name. */
    types: Record<string, string>;
}

/** Everything needed to carry on with a video on another phone. */
export async function packDraft(project: Project): Promise<Blob> {
    const entries: ZipEntry[] = [];
    const types: Record<string, string> = {};
    const keys = [
        project.music?.key,
        ...project.scenes.flatMap(({ clip, voice }) => [clip?.key, voice?.key]),
    ];
    for (const key of new Set(keys)) {
        const blob = key && (await loadMedia(key));
        if (!key || !blob) continue;
        types[key] = blob.type;
        entries.push({ name: key, blob });
    }
    const draft: DraftFile = { version: VERSION, project, types };
    const about = new Blob([JSON.stringify(draft)], {
        type: 'application/json',
    });
    return packZip([{ name: DRAFT, blob: about }, ...entries]);
}

/**
 * Saves the recordings here and returns the video with a new id. The file may
 * come from anyone, so only what a video can hold is taken from it.
 */
export async function openDraft(file: Blob, id: string): Promise<Project> {
    const entries = await readZip(file);
    // Computers often put a folder around the files when packing them again.
    const find = (name: string) =>
        [...entries].find(
            ([path]) => path === name || path.endsWith(`/${name}`)
        )?.[1];
    const saved: string[] = [];
    try {
        const draft = readDraft(await find(DRAFT)?.text());
        const save = async (key: unknown): Promise<string | undefined> => {
            const blob = typeof key === 'string' ? find(key) : undefined;
            const type = draft.types[String(key)];
            if (!blob || !MEDIA_TYPE.test(type)) return undefined;
            const newKey = await saveMedia(new Blob([blob], { type }));
            saved.push(newKey);
            return newKey;
        };
        return await readProject(draft.project, id, save);
    } catch (error) {
        await Promise.all(saved.map((key) => deleteMedia(key)));
        throw error;
    }
}

function readDraft(json: string | undefined): DraftFile {
    try {
        const draft = JSON.parse(json ?? '') as DraftFile;
        if (draft.version === VERSION && draft.project && draft.types) {
            return draft;
        }
    } catch {
        // Not one of ours.
    }
    throw new UnreadableFileError();
}

type Save = (key: unknown) => Promise<string | undefined>;

async function readProject(
    from: Project,
    id: string,
    save: Save
): Promise<Project> {
    const layout = layoutOf(text(from.layoutId));
    const scenes: Scene[] = [];
    for (const [k, planned] of (layout?.scenes ?? []).entries()) {
        const scene = from.scenes?.[k];
        const clip = scene?.clip && (await readClip(scene.clip, save));
        const voice = scene?.voice && (await readVoice(scene.voice, save));
        scenes.push({
            name: planned.name,
            shot: planned.shot,
            hint: planned.hint,
            seconds: Math.round(
                number(scene?.seconds, 3, MAX_SECONDS, planned.seconds)
            ),
            say: text(scene?.say, 2000),
            live: scene?.live === true,
            ...(scene?.isClipMuted === true ? { isClipMuted: true } : {}),
            ...(clip ? { clip } : {}),
            ...(voice ? { voice } : {}),
            ...readEffect(scene?.effect),
            ...(cutKindOf(scene?.cut) ? { cut: scene?.cut } : {}),
        });
    }
    const total = scenes.reduce((sum, { seconds }) => sum + seconds, 0);
    if (total > MAX_SECONDS - CARD_SECONDS) {
        layout?.scenes.forEach(({ seconds }, k) => {
            scenes[k].seconds = seconds;
        });
    }
    const answers: Answers = {};
    for (const key of ANSWERS) answers[key] = text(from.answers?.[key], 2000);
    const ideaId = text(from.ideaId);
    const music = from.music && (await readMusic(from.music, save));
    return {
        id,
        title: text(from.title, 60),
        ideaId: ideaId === 'own' || ideaOf(ideaId) ? ideaId : '',
        answers,
        layoutId: layout?.id ?? '',
        scenes,
        captions: from.captions !== false,
        ...(from.captionStyle
            ? { captionStyle: readCaptionStyle(from.captionStyle) }
            : {}),
        ...(music ? { music } : {}),
        ...(from.levels ? { levels: readLevels(from.levels) } : {}),
        ...(from.isEffectMuted === true ? { isEffectMuted: true } : {}),
        checks: Object.fromEntries(
            Object.entries(from.checks ?? {})
                .slice(0, 20)
                .map(([key, isChecked]) => [key, isChecked === true])
        ),
    };
}

function readEffect(effect: SceneEffect | undefined): {
    effect?: SceneEffect;
} {
    const kind = effectKindOf(effect?.id);
    if (!effect || !kind) return {};
    const words = text(effect.text, kind.text?.longest ?? 0);
    return {
        effect: {
            id: kind.id,
            points: kind.points.map(({ place }, k) => ({
                x: number(effect.points?.[k]?.x, 0, 1, place.x),
                y: number(effect.points?.[k]?.y, 0, 1, place.y),
            })),
            size: number(effect.size, SIZES.least, SIZES.most, 1),
            ...(words ? { text: words } : {}),
        },
    };
}

async function readClip(clip: Clip, save: Save): Promise<Clip | undefined> {
    if (clip.kind === 'photo' && clip.src) {
        return FOOTAGE.find((picture) => picture.clip.src === clip.src)?.clip;
    }
    const key = await save(clip.key);
    if (!key) return undefined;
    if (clip.kind === 'photo') return { kind: 'photo', key };
    const duration = number(clip.duration, 0.1, 7200, 1);
    return {
        kind: 'video',
        key,
        duration,
        start: number(clip.start, 0, duration, 0),
        poster: PICTURE.test(clip.poster) ? clip.poster : '',
        ...(clip.needsReview === true ? { needsReview: true } : {}),
        ...(clip.credit ? { credit: text(clip.credit) } : {}),
        ...readSpoken(clip.spoken, duration),
    };
}

async function readVoice(voice: Voice, save: Save): Promise<Voice | undefined> {
    const key = await save(voice.key);
    if (!key) return undefined;
    const duration = number(voice.duration, 0.1, MAX_SECONDS, 1);
    return { key, duration, ...readSpoken(voice.spoken, duration) };
}

/** Left out unless every word has a time. It can always be worked out again. */
function readSpoken(
    spoken: SpokenWords | undefined,
    duration: number
): { spoken?: SpokenWords } {
    const words = text(spoken?.text, 2000);
    const count = words.split(/\s+/).filter(Boolean).length;
    const times = spoken?.times;
    if (!count || !Array.isArray(times) || times.length !== count) return {};
    let last = 0;
    return {
        spoken: {
            text: words,
            times: times.map((time) => {
                const start = number(time?.[0], last, duration, last);
                last = number(time?.[1], start, duration, start);
                return [start, last];
            }),
        },
    };
}

async function readMusic(music: Music, save: Save): Promise<Music | undefined> {
    const key = await save(music.key);
    if (!key) return undefined;
    const trackId = text(music.trackId);
    const artist = text(music.artist, 60);
    const license = text(music.license);
    return {
        key,
        name: text(music.name, 80),
        duration: number(music.duration, 0.1, 7200, 1),
        ...(trackId ? { trackId } : {}),
        ...(artist ? { artist } : {}),
        ...(license ? { license } : {}),
    };
}

function readLevels(levels: Levels): Levels {
    const level = (value: unknown) => number(value, 0, 2, 1);
    return {
        voice: level(levels.voice),
        clip: level(levels.clip),
        music: level(levels.music),
    };
}

function readCaptionStyle(style: CaptionStyle): CaptionStyle {
    const { left, right, top, bottom } = CAPTION_AREA;
    const otherwise = DEFAULT_CAPTION_STYLE;
    return {
        font:
            CAPTION_FONTS.find(({ id }) => id === style.font)?.id ??
            otherwise.font,
        x: number(style.x, left, right, otherwise.x),
        y: number(style.y, top, bottom, otherwise.y),
        tilt: number(style.tilt, -MAX_TILT, MAX_TILT, otherwise.tilt),
    };
}

const text = (value: unknown, longest = 40): string =>
    typeof value === 'string' ? value.slice(0, longest) : '';

const number = (
    value: unknown,
    least: number,
    most: number,
    otherwise: number
): number =>
    typeof value === 'number' && Number.isFinite(value)
        ? Math.min(most, Math.max(least, value))
        : otherwise;
