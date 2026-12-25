/// <reference types="bun" />
// Which first rows are headers, and which column names are stored and exported. All data is made up
import { describe, expect, test } from 'bun:test';
import { columnNames, detectHeaderRow, exportHeader, renameColumn } from './headerRow';

const table = (...lines: string[]) => lines.map(line => line.split(','));
const detect = (...lines: string[]) => detectHeaderRow(table(...lines));

describe('detectHeaderRow', () => {
    test('names above values', () => {
        expect(detect('Symbol,Price', 'ZZZ,1', 'AAA,2')).toBe(true);
        expect(detect('Run Date,Action', '12/30/2025,Buy', '01/02/2026,Buy')).toBe(true);
        expect(detect('Symbol,Yield,', 'AAA,--,x', 'BBB,2%,y')).toBe(true);
    });

    test('a value in the first row is data', () => {
        expect(detect('ZZZ,1', 'AAA,2')).toBe(false);
        expect(detect('AAA,--', 'BBB,2')).toBe(false);
        expect(detect('12/30/2025,Buy', '01/02/2026,Sell')).toBe(false);
        expect(detect('AAA,2024', 'BBB,10')).toBe(false);
    });

    test('years and dates as column names', () => {
        expect(detect('Region,2024,2025', 'East,10,20', 'West,30,40')).toBe(true);
        expect(detect('Region,Dec 2024,Dec 2025', 'East,$10,$20')).toBe(true);
        expect(detect('AAA,2024,2025', 'BBB,2023,2024')).toBe(false);
    });

    test('text only: a header unless a cell comes again below', () => {
        expect(detect('Name,City', 'Demo One,Paris', 'Demo Two,Rome')).toBe(true);
        expect(detect('AAA,Buy', 'BBB,Sell', 'CCC,Buy')).toBe(false);
        expect(detect('Name,City', 'Demo One,Paris', 'Name,City', 'Demo Two,Rome')).toBe(true);
    });

    test('nothing to tell a header from', () => {
        expect(detectHeaderRow([])).toBe(false);
        expect(detect('Symbol,Price')).toBe(false);
    });
});

describe('column names', () => {
    const rows = table('Symbol,,Price', 'AAA,x,1');

    test('a generated name is shown and not exported', () => {
        expect(columnNames(rows, true, {})).toEqual(['Symbol', 'Col 2', 'Price']);
        expect(exportHeader(rows, true, {})).toEqual(['Symbol', '', 'Price']);
        expect(columnNames(rows, false, {})).toEqual(['Col 1', 'Col 2', 'Col 3']);
        expect(exportHeader(rows, false, {})).toBeNull();
        expect(exportHeader([], false, {})).toBeNull();
    });

    test('a name given by the user is exported, also without a header row', () => {
        expect(exportHeader(rows, true, { 1: 'Note' })).toEqual(['Symbol', 'Note', 'Price']);
        expect(exportHeader(rows, false, { 0: 'Ticker' })).toEqual(['Ticker', '', '']);
        expect(exportHeader(rows, false, { 7: 'Elsewhere' })).toBeNull();
    });
});

describe('renameColumn', () => {
    test('unchanged text stores nothing', () => {
        const names = { 1: 'Note' };
        expect(renameColumn(names, 0, 'Symbol', 'Symbol')).toBe(names);
        expect(renameColumn(names, 0, 'Col 1', ' Col 1 ')).toBe(names);
        expect(renameColumn(names, 1, 'Note', 'Note')).toBe(names);
    });

    test('changed text is stored, empty text brings the own name back', () => {
        expect(renameColumn({}, 0, 'Symbol', ' Ticker ')).toEqual({ 0: 'Ticker' });
        expect(renameColumn({ 0: 'Ticker' }, 0, 'Ticker', '')).toEqual({});
        expect(renameColumn({ 0: 'Ticker' }, 0, 'Ticker', 'Col 1')).toEqual({});
    });
});
