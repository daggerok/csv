/// <reference lib="esnext" />
// Column types: how a column is recognised, compared and sorted. Plain functions, no React (tests: columnTypes.test.ts)

export type ColumnType = 'string' | 'number' | 'percent' | 'currency' | 'marketcap' | 'date';

export const ALL_COLUMN_TYPES: ColumnType[] = ['string', 'number', 'percent', 'currency', 'marketcap', 'date'];

const TYPE_DETECTION_SAMPLE_SIZE = 20;
const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Empty cells and the usual "no value" marks: they never decide a type and always sort last. */
export function isBlank(cell: string): boolean {
    const v = cell.trim();
    return v === '' || v === '--' || v === 'N/A' || v === 'n/a';
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const YEAR_FIRST = /^(\d{4})([-\/.])(\d{1,2})\2(\d{1,2})/;
const YEAR_LAST = /^(\d{1,2})([-\/.])(\d{1,2})\2(\d{4}|\d{2})/;
const MONTH_NAME_FIRST = /^([a-z]{3,9})\.?[\s-]+(?:(\d{1,2})(?:,\s*|[\s-]+))?(\d{4})/i;
const DAY_THEN_MONTH_NAME = /^(\d{1,2})[\s-]+([a-z]{3,9})\.?[\s,-]+(\d{4}|\d{2})/i;
/** After the date: an optional time with an optional zone, and Fidelity's "as of <date>". */
const DATE_TAIL = /^(?:(?:T|,?\s+)(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?\s*([AP]M)?\s*(Z|[+-]\d{2}:?\d{2}|[A-Z]{2,4})?)?(?:\s+as of\s.*)?$/i;

const fullYear = (text: string): number => {
    const y = Number(text);
    return text.length === 4 ? y : y + (y < 70 ? 2000 : 1900);
};

/** Milliseconds of a date, null when the text is not one. `dayFirst` reads 02/01/2026 as January 2. */
export function parseDate(text: string, dayFirst: boolean = false): number | null {
    const value = text.trim();
    let year: number, month: number, day: number;
    let m = value.match(YEAR_FIRST);
    if (m) { year = Number(m[1]); month = Number(m[3]); day = Number(m[4]); }
    else if ((m = value.match(YEAR_LAST))) {
        if (m[4].length === 2 && m[2] !== '/') return null; // 1.2.03 is a version, not a date
        year = fullYear(m[4]);
        // 30.12.2025: with dots the day is always first
        const dayLeads = dayFirst || m[2] === '.';
        month = Number(dayLeads ? m[3] : m[1]);
        day = Number(dayLeads ? m[1] : m[3]);
    } else if ((m = value.match(MONTH_NAME_FIRST)) || (m = value.match(DAY_THEN_MONTH_NAME))) {
        const nameFirst = /^[a-z]/i.test(m[1]);
        const name = (nameFirst ? m[1] : m[2]).toLowerCase();
        month = MONTHS.findIndex(full => full.startsWith(name)) + 1;
        day = Number((nameFirst ? m[2] : m[1]) ?? 1);
        year = fullYear(m[3]);
    } else return null;

    const tail = value.slice(m[0].length).match(DATE_TAIL);
    if (!tail) return null;
    const daysInMonth = month >= 1 && month <= 12 ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 0;
    if (day < 1 || day > daysInMonth) return null;

    let hours = Number(tail[1] ?? 0);
    if (tail[4]) hours = (hours % 12) + (tail[4].toUpperCase() === 'PM' ? 12 : 0);
    let time = Date.UTC(year, month - 1, day) + ((hours * 60 + Number(tail[2] ?? 0)) * 60 + Number(tail[3] ?? 0)) * 1000;
    const zone = tail[5]?.match(/^([+-])(\d{2}):?(\d{2})$/);
    if (zone) time -= (zone[1] === '-' ? -1 : 1) * (Number(zone[2]) * 60 + Number(zone[3])) * 60000;
    return time;
}

/**
 * 02/01/2026 alone can be February 1 or January 2, so the whole column decides: day first only when some row cannot
 * be read month first (30/12/2025) and no row speaks against it (12/30/2025).
 */
export function isDayFirstColumn(rows: readonly string[][], colIndex: number): boolean {
    let dayFirst = false;
    for (const row of rows) {
        const cell = row[colIndex] || '';
        const asMonthFirst = parseDate(cell) !== null;
        const asDayFirst = parseDate(cell, true) !== null;
        if (asMonthFirst && !asDayFirst) return false;
        if (asDayFirst && !asMonthFirst) dayFirst = true;
    }
    return dayFirst;
}

const isDate = (cell: string): boolean => parseDate(cell) !== null || parseDate(cell, true) !== null;

// ---------------------------------------------------------------------------
// Detection
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Amounts
// ---------------------------------------------------------------------------

const SUFFIX_MULTIPLIERS: Record<string, number> = { 'K': 1e3, 'M': 1e6, 'B': 1e9, 'T': 1e12 };

/** The whole value, nothing around it: sign, $, digits (or .5), K/M/B/T or the word, %. */
const AMOUNT = /^([+-])?\s*(\$)?\s*([+-])?\s*(\d[\d.,]*|\.\d+)\s*(thousand|million|billion|trillion|[mbt]n|[kmbt])?\s*(%)?$/i;

interface Amount { value: number; dollar: boolean; suffix: boolean; percent: boolean; }

/** 1,234.56 and 1,500 group thousands; 1,50 and 1.234,56 end in a decimal comma (never three digits after it). */
function toNumber(digits: string): number {
    const decimalComma = /^\d+,(\d{1,2}|\d{4,})$/.test(digits) || /^\d{1,3}(\.\d{3})+,\d+$/.test(digits);
    return Number(decimalComma ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, ''));
}

/** Null when the cell is not one amount. (5.00), -$5 and $-5 are negative. */
export function parseAmount(cell: string): Amount | null {
    let text = cell.trim();
    const bracketed = text.match(/^([+-])?\s*(\$)?\s*\((.*)\)\s*(%)?$/);
    if (bracketed) text = `${bracketed[2] ?? ''}${bracketed[3].trim()}${bracketed[4] ?? ''}`;
    const m = text.match(AMOUNT);
    if (!m) return null;
    const number = toNumber(m[4]);
    if (isNaN(number)) return null;
    const negative = Boolean(bracketed) || m[1] === '-' || m[3] === '-';
    const multiplier = m[5] ? SUFFIX_MULTIPLIERS[m[5][0].toUpperCase()] : 1;
    return { value: (negative ? -number : number) * multiplier, dollar: Boolean(m[2]), suffix: Boolean(m[5]), percent: Boolean(m[6]) };
}

const amountIs = (cell: string, fits: (a: Amount) => boolean): boolean => {
    const amount = parseAmount(cell);
    return amount !== null && fits(amount);
};

const TYPE_TESTS: { type: ColumnType; test: (cell: string) => boolean }[] = [
    { type: 'marketcap', test: s => amountIs(s, a => a.dollar && a.suffix && !a.percent) },
    { type: 'percent', test: s => amountIs(s, a => a.percent && !a.dollar && !a.suffix) },
    { type: 'currency', test: s => amountIs(s, a => a.dollar && !a.suffix && !a.percent) },
    { type: 'number', test: s => amountIs(s, a => !a.dollar && !a.suffix && !a.percent) },
    { type: 'date', test: isDate },
];

/** Type of the values of one column, from the first filled cells at or below row `start`. */
export function detectColumnTypeFrom(rows: readonly string[][], colIndex: number, start: number): ColumnType {
    const samples: string[] = [];
    for (let i = start; i < rows.length && samples.length < TYPE_DETECTION_SAMPLE_SIZE; i++) {
        const val = (rows[i][colIndex] || '').trim();
        if (!isBlank(val)) samples.push(val);
    }
    if (samples.length === 0) return 'string';
    const threshold = samples.length * 0.6;
    for (const { type, test } of TYPE_TESTS) {
        if (samples.filter(test).length >= threshold) return type;
    }
    return 'string';
}

// When row 0 is the header text but is shown as data, it outvotes sparse columns
// (one value plus "--" everywhere else), so retry without it before giving up
export function detectColumnType(rows: readonly string[][], colIndex: number): ColumnType {
    const type = detectColumnTypeFrom(rows, colIndex, 0);
    return type === 'string' && rows.length > 1 ? detectColumnTypeFrom(rows, colIndex, 1) : type;
}

// ---------------------------------------------------------------------------
// Values and sorting
// ---------------------------------------------------------------------------

/** A cell of an amount column; text around the number (12 shares, $5.00 each) still sorts by the number. */
function amountValue(cell: string): number | null {
    const amount = parseAmount(cell);
    if (amount) return amount.value;
    const negative = /^[\s$+]*[-(]/.test(cell);
    const loose = parseFloat(cell.replace(/[$,()\s+-]/g, ''));
    return isNaN(loose) ? null : negative ? -loose : loose;
}

export function extractSortValue(cellValue: string, colType: ColumnType, dayFirst: boolean = false): number | string | null {
    const trimmed = cellValue.trim();
    if (isBlank(trimmed)) return null;
    switch (colType) {
        case 'number':
        case 'percent':
        case 'currency':
        case 'marketcap': return amountValue(trimmed);
        case 'date': return parseDate(trimmed, dayFirst);
        default: return trimmed;
    }
}

export function extractNumericValue(cellValue: string, colType: ColumnType): number | null {
    const v = extractSortValue(cellValue, colType);
    return typeof v === 'number' ? v : null;
}

/** A sorted copy; cells without a value of the type go last in both directions. Every cell is read once, not per comparison. */
export function sortRows(rows: readonly string[][], colIndex: number, direction: 'asc' | 'desc', colType: ColumnType, dayFirst: boolean = false): string[][] {
    const sign = direction === 'asc' ? 1 : -1;
    return rows
        .map(row => ({ row, value: extractSortValue(row[colIndex] || '', colType, dayFirst) }))
        .sort((a, b) => {
            if (a.value === null || b.value === null) return (a.value === null ? 1 : 0) - (b.value === null ? 1 : 0);
            if (typeof a.value === 'string' || typeof b.value === 'string') return sign * naturalCollator.compare(String(a.value), String(b.value));
            return sign * (a.value - b.value);
        })
        .map(({ row }) => row);
}
