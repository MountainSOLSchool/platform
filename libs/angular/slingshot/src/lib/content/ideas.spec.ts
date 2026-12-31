import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { PHOTOS } from './idea-photos';
import { IDEAS, pictureOf } from './ideas';
import { neighborsOf } from './neighbors';

it.each(IDEAS)('has a video and questions for “$name”', ({ videos, look }) => {
    expect(videos.length).toBeGreaterThan(0);
    expect(look.length).toBeGreaterThan(0);
});

it.each(IDEAS)('has someone nearby behind “$name”', ({ id }) => {
    expect(neighborsOf(id).length).toBeGreaterThan(0);
});

it.each(IDEAS)('links each source for “$name” once, over https', ({ id }) => {
    const urls = neighborsOf(id).map(({ source }) => source.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.filter((url) => !url.startsWith('https://'))).toEqual([]);
});

it('has one picture for every idea, and says who took each photo', () => {
    const files = readdirSync(resolve(__dirname, '../../assets/ideas'));
    expect(
        IDEAS.map((idea) => pictureOf(idea).split('/').pop()).sort()
    ).toEqual(files.sort());
    expect(Object.keys(PHOTOS).sort()).toEqual(
        files
            .filter((file) => file.endsWith('.webp'))
            .map((file) => file.replace('.webp', ''))
    );
});
