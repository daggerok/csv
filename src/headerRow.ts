/// <reference lib="esnext" />
// The header of a table: is the first row one, what the columns are called, what goes into an export.
// Plain functions, no React (tests: headerRow.test.ts)
import { detectColumnTypeFrom, isBlank } from './columnTypes';

const HEADER_SCAN_ROWS = 1000;
const YEAR = /^(19|20)\d{2}$/;

/**
 * Tells whether the first row holds column names:
 * - a value in it (number, money, percent, date, "--") means data; two or more years or dates above other values are
 *   names (Region,2024,2025)
 * - text above a column of values means a header
 * - all columns are text: a header, unless one of its cells comes again below it in the same column (Buy, Sell, Buy)
 * A wrong "yes" loses nothing: the row stays on top on screen and in an export, and the checkbox corrects it.
 */
export function detectHeaderRow(rows: readonly string[][]): boolean {
    if (rows.length < 2) return false;
    const first = rows[0];
    let periods = 0;
    let textAboveValues = false;
    for (let i = 0; i < first.length; i++) {
        const cell = first[i].trim();
        if (cell === '') continue;
        if (isBlank(cell)) return false;
        const type = YEAR.test(cell) ? 'year' : detectColumnTypeFrom([first], i, 0);
        const below = detectColumnTypeFrom(rows, i, 1);
        if (type === 'string') { if (below !== 'string') textAboveValues = true; continue; }
        if (type !== 'year' && type !== 'date') return false;
        if (type === 'date' ? below === 'date' : YEAR.test((rows[1][i] ?? '').trim())) return false;
        periods++;
    }
    if (periods === 1) return false;
    if (textAboveValues || periods > 1) return true;
    const end = Math.min(rows.length, HEADER_SCAN_ROWS);
    for (let r = 1; r < end; r++) {
        // the same line again is a repeated header, not data
        const repeated = first.every((cell, i) => cell === rows[r][i]);
        if (!repeated && first.some((cell, i) => cell !== '' && cell === rows[r][i])) return false;
    }
    return true;
}

/** Shown for a column that has no name; never stored and never exported. */
export const generatedName = (colIndex: number): string => `Col ${colIndex + 1}`;

type CustomNames = Record<number, string>;

/** Names from the user or the file, '' for a column without one. */
function knownNames(rows: readonly string[][], hasHeader: boolean, custom: CustomNames): string[] {
    return (rows[0] ?? []).map((cell, i) => custom[i] || (hasHeader ? cell : ''));
}

/** Names on screen. */
export function columnNames(rows: readonly string[][], hasHeader: boolean, custom: CustomNames): string[] {
    return knownNames(rows, hasHeader, custom).map((name, i) => name || generatedName(i));
}

/** Header line of an export, null when neither the file nor the user named a column. */
export function exportHeader(rows: readonly string[][], hasHeader: boolean, custom: CustomNames): string[] | null {
    const names = knownNames(rows, hasHeader, custom);
    return hasHeader || names.some(name => name !== '') ? names : null;
}

/** Custom names after the name editor closes. Unchanged text stores nothing: the shown name may be the file's own. */
export function renameColumn(custom: CustomNames, colIndex: number, shown: string, text: string): CustomNames {
    const name = text.trim();
    if (name === shown.trim()) return custom;
    const next = { ...custom };
    if (name === '' || name === generatedName(colIndex)) delete next[colIndex]; else next[colIndex] = name;
    return next;
}
