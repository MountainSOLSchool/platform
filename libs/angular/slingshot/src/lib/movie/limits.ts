import { MAX_FILE_BYTES, MAX_SECONDS, type Project } from '../model';
import { CannotMakeVideoError } from './errors';
import { totalSeconds } from './time';

export const FRAMES_PER_SECOND = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
/**
 * Half of what phones record. On shaky footage of leaves and water it scored
 * within 2 VMAF points of 8 Mbps, too little to notice.
 */
export const VIDEO_BITRATE = 4_000_000;
export const AUDIO_BITRATE = 128_000;

/**
 * Sound is packed in blocks that can run past the last picture, which would
 * make a 60 second video a little too long. The card is silent anyway.
 */
const SOUND_MARGIN = 0.1;

export function soundSeconds(project: Project): number {
    return totalSeconds(project) - SOUND_MARGIN;
}

export function frameCount(project: Project): number {
    return Math.floor(totalSeconds(project) * FRAMES_PER_SECOND + 1e-6);
}

export function checkLength(project: Project): void {
    const seconds = totalSeconds(project);
    if (seconds > MAX_SECONDS) {
        throw new CannotMakeVideoError(
            `Your video is ${Math.ceil(seconds)} seconds. It has to be ${MAX_SECONDS} or less, so make a scene shorter.`
        );
    }
}

export function checkSize(bytes: number): void {
    if (bytes > MAX_FILE_BYTES) {
        throw new CannotMakeVideoError(
            'The video came out bigger than 200 MB, which is over the limit.'
        );
    }
}
