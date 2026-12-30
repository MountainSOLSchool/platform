import { FOOTAGE } from '../content/footage';
import { layoutOf } from '../content/layouts';
import { ideaOf } from '../content/ideas';
import {
    type Answers,
    CARD_SECONDS,
    type Clip,
    MAX_SECONDS,
    type Project,
    type Scene,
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
    const keys = project.scenes.flatMap(({ clip, voice }) => [
        clip?.key,
        voice?.key,
    ]);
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
            ...(clip ? { clip } : {}),
            ...(voice ? { voice } : {}),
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
    return {
        id,
        title: text(from.title, 60),
        ideaId: ideaId === 'own' || ideaOf(ideaId) ? ideaId : '',
        answers,
        layoutId: layout?.id ?? '',
        scenes,
        captions: from.captions !== false,
        checks: Object.fromEntries(
            Object.entries(from.checks ?? {})
                .slice(0, 20)
                .map(([key, isChecked]) => [key, isChecked === true])
        ),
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
    };
}

async function readVoice(voice: Voice, save: Save): Promise<Voice | undefined> {
    const key = await save(voice.key);
    return key
        ? { key, duration: number(voice.duration, 0.1, MAX_SECONDS, 1) }
        : undefined;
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
