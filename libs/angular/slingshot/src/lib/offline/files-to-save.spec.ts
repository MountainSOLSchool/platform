import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FILES_TO_SAVE } from './files-to-save';

it('saves every picture and font, so none are missing with no signal', () => {
    const folder = resolve(__dirname, '../../assets');
    const files = readdirSync(folder, {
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
    expect([...FILES_TO_SAVE].sort()).toEqual(files.sort());
});
