/// <reference types="bun" />
// Column types and sorting, dates above all. All data is made up
import { describe, expect, test } from 'bun:test';
import { ALL_COLUMN_TYPES, detectColumnType, extractSortValue, isDayFirstColumn, parseDate, sortRows } from './columnTypes';

const column = (...cells: string[]) => cells.map(cell => [cell]);
/** Sorts a one-column table the way the app does: detected type, day or month first from the whole column. */
const sorted = (direction: 'asc' | 'desc', ...cells: string[]) => {
    const rows = column(...cells);
    const type = detectColumnType(rows, 0);
    return sortRows(rows, 0, direction, type, type === 'date' && isDayFirstColumn(rows, 0)).map(([cell]) => cell);
};
const iso = (text: string, dayFirst?: boolean) => { const t = parseDate(text, dayFirst); return t === null ? null : new Date(t).toISOString(); };

describe('dates', () => {
    test('a column of dates sorts by time across the New Year', () => {
        expect(sorted('asc', '01/02/2026', '12/30/2025', '06/15/2025', '02/01/2025')).toEqual(['02/01/2025', '06/15/2025', '12/30/2025', '01/02/2026']);
        expect(sorted('desc', 'Jun-15-2025', 'Jan-02-2026', 'Dec-30-2025')).toEqual(['Jan-02-2026', 'Dec-30-2025', 'Jun-15-2025']);
        expect(sorted('asc', 'Apr 2026', 'Dec 2025', 'Jan 2026')).toEqual(['Dec 2025', 'Jan 2026', 'Apr 2026']);
    });

    test('cells without a date go last in both directions', () => {
        expect(sorted('asc', '--', '01/02/2026', 'Pending', '12/30/2025')).toEqual(['12/30/2025', '01/02/2026', '--', 'Pending']);
        expect(sorted('desc', '--', '12/30/2025', 'Pending', '01/02/2026')).toEqual(['01/02/2026', '12/30/2025', '--', 'Pending']);
    });

    test('one row above 12 makes the whole column day first', () => {
        expect(sorted('asc', '05/01/2026', '30/12/2025', '02/03/2025')).toEqual(['02/03/2025', '30/12/2025', '05/01/2026']);
        expect(isDayFirstColumn(column('01/02/2026', '03/04/2026'), 0)).toBe(false);
        expect(isDayFirstColumn(column('30/12/2025', '12/30/2025'), 0)).toBe(false);
    });

    test('formats', () => {
        for (const text of ['12/30/2025', '12/30/25', '2025-12-30', '2025/12/30', '12-30-2025', '30.12.2025', 'Dec-30-2025', 'Dec 30, 2025', 'December 30 2025', '30-Dec-2025', '30 Dec 25', '12/30/2025 as of 12/29/2025']) {
            expect([text, iso(text)]).toEqual([text, '2025-12-30T00:00:00.000Z']);
        }
        expect(iso('30/12/2025', true)).toBe('2025-12-30T00:00:00.000Z');
        expect(iso('2025-12-30T10:05:07Z')).toBe('2025-12-30T10:05:07.000Z');
        expect(iso('12/30/2025 1:05 PM')).toBe('2025-12-30T13:05:00.000Z');
        expect(iso('12/30/2025 12:05 AM ET')).toBe('2025-12-30T00:05:00.000Z');
        expect(iso('2025-12-30T01:00:00+02:00')).toBe('2025-12-29T23:00:00.000Z');
    });

    test('not dates', () => {
        for (const text of ['', '2025', '02/30/2025', '13/13/2025', '1.2.03', '12-34-5678', 'Dec', 'Decor 30 2025', '12/30/20255', '12/30/2025 and more', '1/2']) {
            expect([text, parseDate(text)]).toEqual([text, null]);
        }
    });
});

describe('other types stay as they were', () => {
    test('detection', () => {
        expect(ALL_COLUMN_TYPES).toContain('date');
        expect(detectColumnType(column('1', '2,000', '-3.5'), 0)).toBe('number');
        expect(detectColumnType(column('1%', '-2.5%'), 0)).toBe('percent');
        expect(detectColumnType(column('$1.00', '-$2', '($3)'), 0)).toBe('currency');
        expect(detectColumnType(column('$1.2B', '$300M'), 0)).toBe('marketcap');
        expect(detectColumnType(column('AAA', 'BBB'), 0)).toBe('string');
        expect(detectColumnType(column('Price', '--', '5', '--'), 0)).toBe('number');
    });

    test('sorting', () => {
        expect(sorted('asc', '10', '9', '--', '1,000')).toEqual(['9', '10', '1,000', '--']);
        expect(sorted('desc', '$1.2B', '$300M', '$2T')).toEqual(['$2T', '$1.2B', '$300M']);
        expect(sorted('asc', 'file10', 'File2', '')).toEqual(['File2', 'file10', '']);
        expect(extractSortValue('($3)', 'currency')).toBe(-3);
    });

    test('equal values keep their order, the input is not changed', () => {
        const rows = [['1', 'a'], ['0', 'b'], ['1', 'c']];
        expect(sortRows(rows, 0, 'desc', 'number').map(r => r[1])).toEqual(['a', 'c', 'b']);
        expect(rows.map(r => r[1])).toEqual(['a', 'b', 'c']);
    });
});

describe('signed amounts', () => {
    const sorted = (values: string[], type: ColumnType) => sortRows(values.map(v => [v]), 0, 'asc', type).map(r => r[0]);

    test('minus and brackets sort below zero in every amount type', () => {
        expect(sorted(['$1.2M', '-$5.0M', '($2.0M)'], 'marketcap')).toEqual(['-$5.0M', '($2.0M)', '$1.2M']);
        expect(sorted(['1.0%', '(2.0%)', '-3%'], 'percent')).toEqual(['-3%', '(2.0%)', '1.0%']);
        expect(sorted(['1', '(5.00)', '.5'], 'number')).toEqual(['(5.00)', '.5', '1']);
        expect(sorted(['$1', '-$5.00', '($2)', '$-3'], 'currency')).toEqual(['-$5.00', '$-3', '($2)', '$1']);
    });

    test('brackets and a leading dot are detected', () => {
        expect(detectColumnType([['(2.0%)'], ['(1.0%)']], 0)).toBe('percent');
        expect(detectColumnType([['(5.00)'], ['.5']], 0)).toBe('number');
    });

    test('a sentence with an amount is text, not a market cap', () => {
        expect(detectColumnType([['Transfer $5.00 to Demo'], ['Transfer $7.00 to Demo']], 0)).toBe('string');
    });

    test('a decimal comma is not a thousands separator', () => {
        expect(sorted(['10,25', '2,5', '1.234,56'], 'number')).toEqual(['2,5', '10,25', '1.234,56']);
        expect(sorted(['1,500', '900'], 'number')).toEqual(['900', '1,500']);
    });
});
