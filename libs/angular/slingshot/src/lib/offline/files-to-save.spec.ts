import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FOOTAGE } from '../content/footage';
import { FILES_TO_SAVE } from './files-to-save';

const folder = resolve(__dirname, '../../assets');

/** All that is there, except the licenses. */
function files(): string[] {
    return readdirSync(folder, {
        recursive: true,
        withFileTypes: true,
    })
        .filter(
            (file) =>
                file.isFile() &&
                !file.name.startsWith('.') &&
                !file.name.endsWith('LICENSE.txt')
        )
        .map((file) =>
            `${file.parentPath}/${file.name}`.slice(folder.length + 1)
        );
}

const isFullPhoto = (file: string) => /^footage\/[^/]+$/.test(file);

it('saves every file but the full photos, so none are missing with no signal', () => {
    const saved = FILES_TO_SAVE.filter((file) => !isFullPhoto(file));
    expect(saved.sort()).toEqual(
        files()
            .filter((file) => !isFullPhoto(file))
            .sort()
    );
});

it('has a full and a small file for every photo, and no others', () => {
    const listed = FOOTAGE.flatMap(({ clip, small }) => [clip.src, small]);
    expect(
        listed.map((src) => src.replace('/assets/slingshot/', '')).sort()
    ).toEqual(
        files()
            .filter((file) => file.startsWith('footage/'))
            .sort()
    );
});

it('saves the first photos in full, and leaves the rest until they are used', () => {
    const full = FILES_TO_SAVE.filter(isFullPhoto);
    expect(full).toHaveLength(15);
    expect(full.every((file) => file.endsWith('.jpg'))).toBe(true);
});
