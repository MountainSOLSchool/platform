import { FOOTAGE, PHOTO_GROUPS } from './footage';

it('gives every photo a name of its own, short enough for the list', () => {
    const names = FOOTAGE.map(({ name }) => name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    names.forEach((name) =>
        expect(name.split(' ').length).toBeLessThanOrEqual(8)
    );
});

it('has something in every group', () => {
    PHOTO_GROUPS.forEach(({ id }) =>
        expect(FOOTAGE.some(({ group }) => group === id)).toBe(true)
    );
});

it('keeps the addresses that saved projects refer to', () => {
    const sources = FOOTAGE.map(({ clip }) => clip.src);
    expect(sources).toEqual(
        expect.arrayContaining([
            '/assets/slingshot/footage/creek.jpg',
            '/assets/slingshot/footage/woods.jpg',
        ])
    );
});
