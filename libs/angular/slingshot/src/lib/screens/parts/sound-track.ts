import type { VideoClip } from '../../model';
import { loadMedia } from '../../movie';

/** Only says no when it's sure, so nobody misses a choice they had. */
export async function hasSoundTrack({ key }: VideoClip): Promise<boolean> {
    try {
        const blob = await loadMedia(key);
        if (!blob) return true;
        const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny');
        const input = new Input({
            formats: ALL_FORMATS,
            source: new BlobSource(blob),
        });
        try {
            return !!(await input.getPrimaryAudioTrack());
        } finally {
            input.dispose();
        }
    } catch {
        return true;
    }
}
