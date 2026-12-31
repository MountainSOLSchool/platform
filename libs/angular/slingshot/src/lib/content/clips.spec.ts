import { CLIP_GROUPS, clipsFor, clipUrl, FREE_CLIPS } from './clips';
import { ideaOf } from './ideas';

it.each(FREE_CLIPS)('has a real place in the app for “$name”', (clip) => {
    expect(CLIP_GROUPS.some(({ id }) => id === clip.group)).toBe(true);
    expect(clip.topics.length).toBeGreaterThan(0);
    clip.topics.forEach((topic) => expect(ideaOf(topic)?.id).toBe(topic));
    expect(clip.source).toMatch(
        /^https:\/\/(archive\.org\/details\/|commons\.wikimedia\.org\/wiki\/File:)/
    );
    expect(clip.credit).not.toBe('');
    expect(clip.place).not.toBe('');
});

it('names every file once', () => {
    const files = FREE_CLIPS.map(({ file }) => file);
    expect(new Set(files).size).toBe(files.length);
    expect(clipUrl(FREE_CLIPS[0], 'mp4')).toContain('slingshot%2Fclips%2F');
});

it('puts clips for the topic first and leaves none out', () => {
    const clips = clipsFor('trout');
    expect(clips[0].topics).toContain('trout');
    expect(clips).toHaveLength(FREE_CLIPS.length);
    expect(clipsFor('own')).toEqual(FREE_CLIPS);
    expect(
        clipsFor('bats', { group: 'water' }).every((c) => c.group === 'water')
    ).toBe(true);
});

it.each([
    ['creeks', 'A shady creek'],
    ['bee', 'Honey bees at the door of a hive'],
    ['bu', 'A bumblebee on a purple flower'],
    ['bee', 'A bumblebee on a purple flower'],
    ['bees', 'Bumblebees on pink flowers'],
    ['solar', 'Morning sun on a solar panel'],
    ['west virginia', 'Harpers Ferry from above'],
    ['wildfire', 'Fire and smoke between tree trunks'],
])('finds clips for “%s”', (search, name) => {
    const found = clipsFor('own', { search }).map((clip) => clip.name);
    expect(found).toContain(name);
    expect(found.length).toBeLessThan(FREE_CLIPS.length);
});

it.each(['spaceship', 'ant'])('finds nothing for “%s”', (search) => {
    expect(clipsFor('own', { search })).toEqual([]);
});

it('shows the closest first', () => {
    const [first, second] = clipsFor('own', { search: 'flood' });
    expect(first.name).toMatch(/flood/i);
    expect(second.name).toMatch(/flood/i);
});
