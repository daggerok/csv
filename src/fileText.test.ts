/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { decodeText } from './fileText';

const decode = (...bytes: number[]) => decodeText(new Uint8Array(bytes).buffer);

describe('decodeText', () => {
    test('reads UTF-8 and drops its byte order mark', () => {
        expect(decode(0xef, 0xbb, 0xbf, 0x5a, 0xc3, 0xbc)).toBe('Zü');
    });

    test('reads Windows-1252 when the bytes are not UTF-8', () => {
        expect(decode(0x5a, 0xfc, 0x72, 0x69, 0x63, 0x68, 0x20, 0x80)).toBe('Zürich €');
    });

    test('reads UTF-16 with a byte order mark', () => {
        expect(decode(0xff, 0xfe, 0x41, 0x00)).toBe('A');
    });
});
