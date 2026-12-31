import { UnreadableFileError } from './errors';

export interface ZipEntry {
    name: string;
    blob: Blob;
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const END_SIZE = 22;
const UTF8_NAMES = 0x0800;
const STORED = 0;
const DEFLATED = 8;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
});

export function crc32(bytes: Uint8Array): number {
    let c = 0xffffffff;
    for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

/** Lays out numbers one after another, as [value, bytes]. */
function header(...fields: [value: number, size: 2 | 4][]): ArrayBuffer {
    const length = fields.reduce((sum, [, size]) => sum + size, 0);
    const view = new DataView(new ArrayBuffer(length));
    let at = 0;
    for (const [value, size] of fields) {
        if (size === 2) view.setUint16(at, value, true);
        else view.setUint32(at, value, true);
        at += size;
    }
    return view.buffer;
}

/** Video and sound don't shrink, so nothing is compressed. */
export async function packZip(entries: ZipEntry[]): Promise<Blob> {
    const files: BlobPart[] = [];
    const list: BlobPart[] = [];
    let offset = 0;
    let listSize = 0;
    for (const { name, blob } of entries) {
        const nameBytes = new TextEncoder().encode(name);
        // One at a time, so a phone never holds every clip in memory.
        const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
        const about: [number, 2 | 4][] = [
            [20, 2],
            [UTF8_NAMES, 2],
            [STORED, 2],
            [0, 2],
            [0x21, 2],
            [crc, 4],
            [blob.size, 4],
            [blob.size, 4],
            [nameBytes.length, 2],
            [0, 2],
        ];
        files.push(header([LOCAL, 4], ...about), nameBytes, blob);
        list.push(
            header(
                [CENTRAL, 4],
                [20, 2],
                ...about,
                [0, 2],
                [0, 2],
                [0, 2],
                [0, 4],
                [offset, 4]
            ),
            nameBytes
        );
        offset += 30 + nameBytes.length + blob.size;
        listSize += 46 + nameBytes.length;
    }
    const end = header(
        [END, 4],
        [0, 2],
        [0, 2],
        [entries.length, 2],
        [entries.length, 2],
        [listSize, 4],
        [offset, 4],
        [0, 2]
    );
    return new Blob([...files, ...list, end], { type: 'application/zip' });
}

/** Reads only the list of files, so a large one isn't loaded whole. */
export async function readZip(zip: Blob): Promise<Map<string, Blob>> {
    try {
        return await readEntries(zip);
    } catch {
        throw new UnreadableFileError();
    }
}

async function readEntries(zip: Blob): Promise<Map<string, Blob>> {
    const tail = await viewOf(zip.slice(-(END_SIZE + 0xffff)));
    let end = tail.byteLength - END_SIZE;
    while (tail.getUint32(end, true) !== END) end--;
    const count = tail.getUint16(end + 10, true);
    const listSize = tail.getUint32(end + 12, true);
    const listStart = tail.getUint32(end + 16, true);
    const list = await viewOf(zip.slice(listStart, listStart + listSize));

    const entries = new Map<string, Blob>();
    let at = 0;
    for (let k = 0; k < count; k++) {
        if (list.getUint32(at, true) !== CENTRAL) throw new Error('Bad list');
        const method = list.getUint16(at + 10, true);
        const size = list.getUint32(at + 20, true);
        const nameLength = list.getUint16(at + 28, true);
        const extras =
            list.getUint16(at + 30, true) + list.getUint16(at + 32, true);
        const start = list.getUint32(at + 42, true);
        const name = new TextDecoder().decode(
            new Uint8Array(list.buffer, at + 46, nameLength)
        );
        const local = await viewOf(zip.slice(start, start + 30));
        const from =
            start + 30 + local.getUint16(26, true) + local.getUint16(28, true);
        entries.set(name, await unpack(zip.slice(from, from + size), method));
        at += 46 + nameLength + extras;
    }
    return entries;
}

async function viewOf(blob: Blob): Promise<DataView> {
    return new DataView(await blob.arrayBuffer());
}

/** A computer that unpacked and packed it again will have compressed it. */
async function unpack(blob: Blob, method: number): Promise<Blob> {
    if (method === STORED) return blob;
    if (method !== DEFLATED) throw new Error('Unknown compression');
    return new Response(
        blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))
    ).blob();
}
