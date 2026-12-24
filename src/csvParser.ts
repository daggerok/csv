// Reads a CSV text and finds the table in it: plain functions, no React (tests: csvParser.test.ts)

/** RFC 4180 split of the whole text into rows: quoted fields may contain commas, "" and newlines. */
export function parseCSVText(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let inQuotes = false;
    let sawAny = false;
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (inQuotes) {
            if (char === '"') {
                if (text[i + 1] === '"') { field += '"'; i++; }
                else inQuotes = false;
            } else field += char;
            continue;
        }
        // A quote opens a quoted field only as the first character of the field: a bare " inside a value
        // (PIPE 12" STEEL) is text, otherwise the rest of the file is swallowed into one field
        if (char === '"' && field.trim() === '') { inQuotes = true; sawAny = true; field = ''; continue; }
        if (char === ',') { row.push(field.trim()); field = ''; sawAny = true; continue; }
        if (char === '\r' && text[i + 1] === '\n') continue;
        if (char === '\n' || char === '\r') {
            row.push(field.trim());
            if (sawAny || row.length > 1) rows.push(row);
            row = []; field = ''; sawAny = false;
            continue;
        }
        field += char; sawAny = true;
    }
    row.push(field.trim());
    if (sawAny || row.length > 1) rows.push(row);
    return rows;
}

/** Longest row length. A loop, not Math.max(...rows): spreading ~150k+ arguments overflows the V8 stack. */
export function maxRowLength(rows: readonly (readonly unknown[])[], min = 0): number {
    let max = min;
    for (const row of rows) if (row.length > max) max = row.length;
    return max;
}

export interface ExtractedTable {
    /** Rows of the table, all padded to the same width. */
    rows: string[][];
    /** Non-empty rows of the file that are not in `rows`: preamble, footer, other sections. */
    skippedRows: number;
}

/**
 * Finds the table: the longest block of rows, on a tie the wider one.
 * A block starts at a row of the usual width and ends at a row of one cell (a title or a sentence). Every row of two
 * or more cells between them is kept and padded, however short or wide it is: a missing or an extra cell must not
 * drop the row or cut the table. The price: an unquoted sentence with commas right after the table becomes a row
 */
export function extractValidTableData(rawText: string): ExtractedTable {
    const parsedLines = parseCSVText(rawText).filter(row => row.some(cell => cell !== ''));
    if (parsedLines.length === 0) return { rows: [], skippedRows: 0 };
    const colCounts = new Map<number, number>();
    for (const row of parsedLines) if (row.length >= 2) colCounts.set(row.length, (colCounts.get(row.length) ?? 0) + 1);
    // The most common width; on a tie the larger one: two "name,value" lines above a header and one data row
    // must not win over the table
    let targetColLength = 0, maxOccurrences = 0;
    for (const [length, count] of colCounts) {
        if (count > maxOccurrences || (count === maxOccurrences && length > targetColLength)) { maxOccurrences = count; targetColLength = length; }
    }
    if (targetColLength === 0) return { rows: parsedLines, skippedRows: 0 }; // one column only

    let tableData: string[][] = [];
    let block: string[][] = [];
    const closeBlock = () => {
        if (block.length > tableData.length || (block.length === tableData.length && maxRowLength(block) > maxRowLength(tableData))) tableData = block;
        block = [];
    };
    for (const row of parsedLines) {
        if (row.length < 2) { closeBlock(); continue; }
        // Rows one field shorter start the table too: Fidelity data rows end with a comma, so the
        // header has one field less than every data row and used to be dropped. A wider preamble line never starts it
        const starts = row.length >= targetColLength - 1 && row.length <= targetColLength;
        if (block.length > 0 || starts) block.push(row);
    }
    closeBlock();

    let width = maxRowLength(tableData);
    // a trailing column that is empty in every row (the trailing comma) is not a column
    while (width > 1 && tableData.every(r => (r[width - 1] ?? '') === '')) width--;
    return {
        rows: tableData.map(r => (r.length >= width ? r.slice(0, width) : [...r, ...Array.from({ length: width - r.length }, () => '')])),
        skippedRows: parsedLines.length - tableData.length,
    };
}
