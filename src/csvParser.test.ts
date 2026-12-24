/// <reference types="bun" />
// The table found in a CSV text: no row is lost without being counted. All data is made up
import { describe, expect, test } from 'bun:test';
import { extractValidTableData } from './csvParser';

const HEADER = 'Symbol,Name,Shares,Price,Value';
const line = (i: number) => `SYM${i},Fund ${i},${i},10,${i * 10}`;
const lines = (count: number) => Array.from({ length: count }, (_, i) => line(i + 1));
const extract = (...rows: string[]) => extractValidTableData(rows.join('\n'));

describe('extractValidTableData', () => {
    test('a row with two missing cells stays, padded, and does not cut the table', () => {
        const data = lines(100);
        data[1] = 'SYM2,Fund 2,2';
        const { rows, skippedRows } = extract(HEADER, ...data);
        expect([rows.length, skippedRows]).toEqual([101, 0]);
        expect(rows[2]).toEqual(['SYM2', 'Fund 2', '2', '', '']);
        expect(rows[100][0]).toBe('SYM100');
    });

    test('a row with two extra cells stays with all its cells', () => {
        const { rows, skippedRows } = extract(HEADER, line(1), 'SYM2,Fund, Growth, Large,2,10,20', line(3), line(4));
        expect([rows.length, skippedRows]).toEqual([5, 0]);
        expect(rows[2]).toEqual(['SYM2', 'Fund', 'Growth', 'Large', '2', '10', '20']);
        expect(rows.every(r => r.length === 7)).toBe(true);
    });

    test('the longest block wins over a summary above it, the rest is counted', () => {
        const { rows, skippedRows } = extract('A,B,C,D,E', '1,2,3,4,5', 'Positions', HEADER, ...lines(50));
        expect([rows.length, skippedRows]).toEqual([51, 3]);
        expect(rows[0]).toEqual(HEADER.split(','));
    });

    test('Fidelity shape: preamble, trailing commas and quoted footer', () => {
        const { rows, skippedRows } = extract('Brokerage', '', HEADER, `${line(1)},`, `${line(2)},`, '', '"Made up text, with commas, in quotes"', 'Date downloaded');
        expect(rows).toEqual([HEADER.split(','), line(1).split(','), line(2).split(',')]);
        expect(skippedRows).toBe(3);
    });

    test('on a tie the wider table wins over name,value lines above it', () => {
        const { rows, skippedRows } = extract('Account,Demo', 'Owner,Demo', HEADER, line(1));
        expect(rows).toEqual([HEADER.split(','), line(1).split(',')]);
        expect(skippedRows).toBe(2);
    });

    test('blocks of equal length: the wider one', () => {
        const { rows, skippedRows } = extract('a,b,c,d', '1,2,3,4', 'Title', 'a,b,c,d,e', '1,2,3,4,5');
        expect(rows).toEqual([['a', 'b', 'c', 'd', 'e'], ['1', '2', '3', '4', '5']]);
        expect(skippedRows).toBe(3);
    });

    test('an empty file and a file of one column', () => {
        expect(extractValidTableData('')).toEqual({ rows: [], skippedRows: 0 });
        expect(extract('Symbol', 'AAA', 'BBB')).toEqual({ rows: [['Symbol'], ['AAA'], ['BBB']], skippedRows: 0 });
    });
});
