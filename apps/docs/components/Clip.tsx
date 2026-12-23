import fs from 'node:fs';
import path from 'node:path';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

function clipExists(slug: string): boolean {
    const candidates = [
        path.join(process.cwd(), 'apps/docs/public/clips', `${slug}.mp4`),
        path.join(process.cwd(), 'public/clips', `${slug}.mp4`),
    ];
    return candidates.some((p) => fs.existsSync(p));
}

export interface ClipProps {
    /** Plays `public/clips/<slug>.mp4`, with `<slug>.jpg` as the poster frame. */
    slug: string;
    caption?: string;
    /** Recorded on a phone-sized screen, so it's shown at about that size. */
    phone?: boolean;
}

/**
 * A short, silent demo clip that loops like a GIF (MP4 is a fraction of a
 * GIF's size). Controls stay on so readers can pause or scrub.
 */
export function Clip({ slug, caption, phone }: ClipProps) {
    if (!clipExists(slug)) {
        return (
            <aside
                className="sol-shot sol-shot--pending"
                data-clip={slug}
                role="note"
            >
                <strong>🎬 Clip pending</strong>
                <span>{caption ?? slug}</span>
                <code>{slug}</code>
            </aside>
        );
    }
    return (
        <figure
            className={`sol-shot sol-clip${phone ? ' sol-clip--phone' : ''}`}
        >
            <video
                src={`${BASE_PATH}/clips/${slug}.mp4`}
                poster={`${BASE_PATH}/clips/${slug}.jpg`}
                autoPlay
                loop
                muted
                playsInline
                controls
                preload="metadata"
                aria-label={caption ?? slug}
            />
            {caption ? <figcaption>{caption}</figcaption> : null}
        </figure>
    );
}

export default Clip;
