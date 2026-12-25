/// <reference lib="esnext" />
// The text of a loaded file: plain function, no React (tests: fileText.test.ts)

/** UTF-16 by its byte order mark, else strict UTF-8, else Windows-1252 (old spreadsheet exports). */
export function decodeText(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder('windows-1252').decode(bytes);
    }
}
