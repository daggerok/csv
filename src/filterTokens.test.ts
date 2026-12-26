/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { parseNumericToken, tokenizeFilterInput } from './filterTokens';

/** Tokens of a numeric column, numbers read: ',' is OR, neighbours are AND. */
const read = (input: string): string[] => tokenizeFilterInput(input, true).map(token => {
    const c = parseNumericToken(token);
    return c ? `${c.operator}${c.value}` : token;
});

describe('numeric filter', () => {
    test('a comma inside a number is decimal unless three digits follow it', () => {
        expect(read('>1,5')).toEqual(['>1.5']);
        expect(read('!>=$-1,50%')).toEqual(['<-1.5']);
        expect(read('1,2345')).toEqual(['=1.2345']);
        expect(read('>1.234,5')).toEqual(['>1234.5']);
        expect(read('>1,000')).toEqual(['>1000']);
        expect(read('<1,234,567.5')).toEqual(['<1234567.5']);
        expect(read('"1,5"')).toEqual(['=1.5']);
    });

    test('a space still means AND', () => {
        expect(read('>1,5 <2,5')).toEqual(['>1.5', '<2.5']);
    });

    test('a comma with a space or before an operator or sign still means OR', () => {
        expect(read('10, 100')).toEqual(['=10', ',', '=100']);
        expect(read('1 ,5')).toEqual(['=1', ',', '=5']);
        expect(read('1,>5')).toEqual(['=1', ',', '>5']);
        expect(read('1,-5')).toEqual(['=1', ',', '=-5']);
        expect(read('abc,5')).toEqual(['abc', ',', '=5']);
    });

    test('a list without spaces that is not one number stays a list', () => {
        expect(read('1,5,10')).toEqual(['=1', ',', '=5', ',', '=10']);
    });

    test('a text column splits at every comma', () => {
        expect(tokenizeFilterInput('1,5')).toEqual(['1', ',', '5']);
    });
});
