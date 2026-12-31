import { RecordingError } from './errors';
import { setSession } from './sound';

export interface RecordingOptions {
    kind: 'video' | 'audio';
    maxSeconds: number;
    onTime: (seconds: number) => void;
}

export interface Recording {
    /**
     * Also resolves with what was recorded so far when the camera is taken away
     * or the page is hidden. Throws `RecordingError` when that is less than a
     * second.
     */
    done: Promise<Blob>;
    /**
     * Whether it ended because the page was hidden or the camera or microphone
     * was taken away. Read it after `done`.
     */
    readonly wasInterrupted: boolean;
    stop(): void;
}

const MIN_SECONDS = 1;

const TYPES = {
    video: [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm',
    ],
    audio: ['audio/mp4', 'audio/webm'],
};

const MICROPHONE: MediaTrackConstraints = {
    echoCancellation: false,
    noiseSuppression: true,
    autoGainControl: true,
};

function capture(constraints: MediaStreamConstraints): Promise<MediaStream> {
    setSession('auto');
    if (!navigator.mediaDevices?.getUserMedia) {
        return Promise.reject(
            new DOMException('No camera or microphone here', 'NotFoundError')
        );
    }
    return navigator.mediaDevices.getUserMedia(constraints);
}

/** The screen that opened it stops its tracks when it is done with it. */
export function openCamera(
    facing: 'user' | 'environment'
): Promise<MediaStream> {
    return capture({
        video: {
            facingMode: facing,
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            frameRate: { ideal: 30 },
        },
        audio: true,
    });
}

export function openMicrophone(): Promise<MediaStream> {
    return capture({ audio: MICROPHONE });
}

export function record(
    stream: MediaStream,
    { kind, maxSeconds, onTime }: RecordingOptions
): Recording {
    let stop: () => void = () => undefined;
    let wasInterrupted = false;
    const done = new Promise<Blob>((resolve, reject) => {
        if (typeof MediaRecorder === 'undefined') {
            throw new RecordingError();
        }
        const tracks =
            kind === 'video' ? stream.getTracks() : stream.getAudioTracks();
        const recorder = new MediaRecorder(new MediaStream(tracks), {
            mimeType: TYPES[kind].find((type) =>
                MediaRecorder.isTypeSupported(type)
            ),
            audioBitsPerSecond: 128_000,
            ...(kind === 'video' ? { videoBitsPerSecond: 8_000_000 } : {}),
        });
        const parts: Blob[] = [];
        let startedAt: number | undefined;
        let endedAt: number | undefined;

        stop = () => {
            if (recorder.state !== 'inactive') {
                endedAt = performance.now();
                recorder.stop();
            }
        };
        const interrupt = () => {
            wasInterrupted ||= recorder.state !== 'inactive';
            stop();
        };
        const stopWhenHidden = () => document.hidden && interrupt();
        /** Another app took the camera. It also flickers off for a moment at times. */
        const stopWhenMuted = ({ target }: Event) =>
            setTimeout(
                () => (target as MediaStreamTrack).muted && interrupt(),
                700
            );
        const timer = setInterval(() => {
            if (startedAt === undefined) {
                return;
            }
            const seconds = (performance.now() - startedAt) / 1000;
            onTime(Math.min(seconds, maxSeconds));
            if (seconds >= maxSeconds) {
                stop();
            }
        }, 100);

        recorder.onstart = () => (startedAt = performance.now());
        recorder.ondataavailable = ({ data }) => {
            if (data.size) {
                parts.push(data);
            }
        };
        recorder.onerror = interrupt;
        recorder.onstop = () => {
            // Without a call to `stop`, the browser ended it.
            wasInterrupted ||= endedAt === undefined;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', stopWhenHidden);
            tracks.forEach((track) => {
                track.removeEventListener('ended', interrupt);
                track.removeEventListener('mute', stopWhenMuted);
            });
            const type = recorder.mimeType || TYPES[kind][0];
            const blob = new Blob(parts, { type: type.split(';')[0] });
            const end = endedAt ?? performance.now();
            const seconds = (end - (startedAt ?? end)) / 1000;
            if (blob.size && seconds >= Math.min(MIN_SECONDS, maxSeconds)) {
                resolve(blob);
            } else {
                reject(new RecordingError());
            }
        };
        try {
            recorder.start();
        } catch {
            clearInterval(timer);
            throw new RecordingError();
        }
        document.addEventListener('visibilitychange', stopWhenHidden);
        tracks.forEach((track) => {
            track.addEventListener('ended', interrupt);
            track.addEventListener('mute', stopWhenMuted);
        });
    });
    return {
        done,
        get wasInterrupted() {
            return wasInterrupted;
        },
        stop: () => stop(),
    };
}
