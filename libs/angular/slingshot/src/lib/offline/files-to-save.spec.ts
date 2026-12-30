import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FILES_TO_SAVE } from './files-to-save';

it('saves every picture, so none are missing with no signal', () => {
    const folder = resolve(__dirname, '../../assets');
    const pictures = readdirSync(folder, {
        recursive: true,
        withFileTypes: true,
    })
        .filter((file) => file.isFile() && !file.name.startsWith('.'))
        .map((file) =>
            `${file.parentPath}/${file.name}`.slice(folder.length + 1)
        );
    expect([...FILES_TO_SAVE].sort()).toEqual(pictures.sort());
});
