export function fileName(title: string, extension: 'mp4' | 'zip'): string {
    const words = title.replace(/[^\p{L}\p{N} ]+/gu, '').trim();
    return `${words.replace(/ +/g, '-') || 'slingshot'}.${extension}`;
}
