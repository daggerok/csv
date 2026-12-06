// main.tsx
/**
 * ============================================================================
 * AGENTIC AI ENFORCED SPECIFICATION & GUIDELINES (CRITICAL)
 * ============================================================================
 * 1. PERSIST ALL COMMENTS: Under no circumstances should ANY code comments,
 * system design docs, or type descriptors be removed or truncated.
 * 2. AGENT READ-WRITE RULE: If a future deployment or agent updates the code,
 * this header section and related documentation blocks MUST be kept accurate,
 * expanded, and dynamically synchronized with the feature upgrades.
 * 3. SINGLE-FILE CONTINUITY: Keep the core architecture completely self-contained
 * within this file to maximize maintainability for automated development pipelines.
 * The one exception is the shared icon set (`icons.tsx`: `ExportIcon`, `ImportIcon`,
 * `ICON_BUTTON`, `IconButton`) and its menu (`MenuButton.tsx`): UI used more than once
 * is a reusable component in its own file (workspace rule reusable-components).
 * ============================================================================
 *
 * ============================================================================
 * AGENTIC AI DOCUMENTATION & SYSTEM ARCHITECTURE
 * ============================================================================
 *
 * PROJECT: CSV Viewer — Data Viewer & Cleaner
 * ENVIRONMENT: Bun, Parcel, React, TypeScript, TailwindCSS v4
 *
 * MODULES & FEATURES:
 * 1. [Types & State Management]
 * - `AppSettings`: Stores UI/UX settings (theme, header configurations,
 * multi-file merge state, custom column name mappings, column type overrides,
 * rememberData flag, structural sticky flags, and persisted column filters).
 * - `DataSet`: Represents a parsed CSV file with cleaned table rows.
 * - `SortState`: Tracks current sort column index and direction (asc/desc/null).
 * - Settings are initialized SYNCHRONOUSLY from `localStorage` to prevent
 * race conditions and theme flickering during development/strict mode.
 * - Export/Import settings to JSON allows multi-project configurations,
 * including persistence of custom column headers, types, merge, sticky toggles,
 * and column filters.
 *
 * 2. [Heuristic CSV Parser (`parseCSVText` & `extractValidTableData`)]
 * - CSVs may contain unstructured preamble/postamble.
 * - The heuristic algorithm splits the file into rows in one quote-aware pass
 * (quoted fields may contain commas, "" and newlines), and counts columns.
 * - It isolates the longest contiguous block of rows that share the same
 * (or majority) column length, effectively stripping out non-tabular text
 * and account summaries.
 *
 * 3. [Dynamic Column Renaming & Custom Headers Registry]
 * - Allows inline editing of table headers using a pencil button.
 * - Tracks the explicitly clicked header via a composite key (`fileIndex-colIndex`) to
 *   prevent focus-stealing, immediate unmount loops, and layout jumps during multi-file Merge View.
 * - Custom names are stored inside `settings.columnCustomNames` mapped by index.
 * - Works universally: if a file has no header row, user-defined names are preserved
 *   and injected seamlessly across file reloads.
 * - Inline edit widget provides three interaction paths:
 *     a) SAVE: Enter key OR click ✓ button → commits `editHeaderValue` to `columnCustomNames`.
 *     b) CANCEL: Escape key OR click ✗ button → discards changes, reverts to previous name.
 *     c) BLUR: When input loses focus (e.g. clicking elsewhere), the system checks a
 *        `cancelledRef` flag. If cancel was explicitly triggered (via Escape or ✗ button),
 *        blur is suppressed (no save). Otherwise blur performs save (desktop convenience).
 *   - The ✓ and ✗ buttons use `onMouseDown` with `e.preventDefault()` to prevent them from
 *     stealing focus from the input and triggering a premature blur event.
 *
 * 4. [Multi-File Merging & Flex/Grid Cross-Axis Sticky Layout Engine]
 * - Toggleable `mergeFiles` strategy inside app settings layout.
 * - Toggleable `stickyHeaders` control switch to explicitly manage layout viewports.
 * - Tab View (Disabled): Standard separate tab selection between isolated sheets.
 * - Merge View (Enabled): Disables tabs and cascades all selected files sequentially.
 * - Multi-Axis Fixed Layout: Replaces native tables in Merge mode with structured
 * CSS Grid row containers. The filename banner utilizes dual-axis stickiness (`sticky top-0 left-0`)
 * alongside an adaptive explicit dynamic content width (`w-max min-w-full`) to freeze on both
 * vertical and horizontal scrolls without subpixel gap separation leaks.
 *
 * 5. [Natural Sort Order Synchronization]
 * - Uses `Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })`
 * to sort imported datasets by file name natively. This ensures `file2.csv`
 * appears before `file10.csv`.
 *
 * 6. [Two-Phase Async Pipeline with Paint-Aware Spinner Lifecycle]
 * - PHASE 1 — PARSE: Files are read and parsed sequentially via `processFileAsync`.
 *   Each file yields to the main thread between I/O and CPU-bound parsing so the
 *   spinner can repaint with per-file progress. Parsed results are accumulated in
 *   a local staging array, NOT committed to React state yet.
 * - PHASE 2 — RENDER: After all files are parsed, `loadingState.phase` transitions
 *   to `'rendering'` and the staged data is committed to `dataSets` in a single
 *   `setDataSets()` call. The spinner remains visible showing "Rendering…".
 * - PAINT DETECTION: A `useEffect` watches for the `rendering` phase and uses
 *   double-`requestAnimationFrame` gating (`waitForPaint`) — the first rAF fires
 *   after React commits to the DOM, the second fires after the browser has
 *   actually composited and painted those DOM changes to screen. Only then is
 *   `loadingState` reset to dismiss the overlay.
 *
 * 7. [Layout-Heavy Settings Toggle Protection]
 * - Certain settings changes cause massive DOM restructuring when data is loaded.
 * - These "expensive" toggles are intercepted by `updateSettingWithSpinner`.
 *
 * 8. [Column Type System & Smart Sort Engine]
 * - Each column can be assigned a `ColumnType` that controls sort comparison behavior.
 * - Supported types: 'string', 'number', 'percent', 'currency', 'marketcap'.
 * - Auto-detection via regex sampling. Manual override via type badge click.
 *
 * 9. [Column Filter Engine]
 * - Per-column filter expressions parsed via `parseFilterExpression`.
 * - Expression grammar:
 *
 *   STRING MODE (type = string | marketcap):
 *     Tokens separated by SPACE = AND operation (all must match).
 *     Tokens separated by COMMA = OR operation (any must match).
 *     Quoted tokens: "multi word" or 'multi word' = treated as single token.
 *     Negation: !token or !"multi word" = must NOT contain.
 *     All matching is case-insensitive substring (contains).
 *
 *   NUMERIC MODE (type = number | percent | currency):
 *     Operators: =, !=, >, >=, <, <=
 *     Bare number = equals: `22` means `=22`
 *     Negation shorthand: `!22` means `!=22`
 *     Space = AND, Comma = OR (same as string mode).
 *
 * - Filter input is DEBOUNCED via `FILTER_DEBOUNCE_MS` constant.
 *   The `ColumnFilterInput` component maintains its own local input state
 *   for instant visual feedback, then debounces the actual filter application
 *   to the parent via a `setTimeout` timer stored in a `useRef`. This prevents
 *   expensive re-filtering on every keystroke while keeping the input responsive.
 *   Clearing the filter (via ✗ button) bypasses the debounce and applies immediately.
 *
 * - FILTER PERSISTENCE: Column filters are stored in `settings.columnFilters`
 *   (Record<number, string>) and persisted to localStorage alongside all other
 *   settings. On app boot / settings restore, filters are rehydrated from the
 *   saved settings. The local `columnFilters` state is initialized from settings
 *   and synced back on every change. Reset Settings and Clear All Filters both
 *   clear persisted filters.
 *
 * 10. [Remember Data — LocalStorage Persistence for Imported Datasets]
 * - Toggleable via `settings.rememberData` checkbox in the header settings bar.
 * - When ENABLED:
 *     a) On every `dataSets` change, the current datasets are serialized to JSON
 *        and written to `localStorage` under key `LOCALSTORAGE_DATA_KEY`.
 *     b) On app boot, if `rememberData` is true AND stored data exists, datasets
 *        are restored ASYNCHRONOUSLY after the first React paint. The spinner
 *        is shown first, then data is parsed off the critical path, preventing
 *        any main-thread blocking or frozen-page experience.
 *     c) A size guard (`LOCALSTORAGE_MAX_DATA_MB`) prevents writes that would
 *        exceed the browser's localStorage quota. If the serialized data exceeds
 *        this limit, the write is skipped and a console warning is emitted.
 *        The setting remains enabled so smaller future imports will still persist.
 * - When DISABLED:
 *     a) Stored data under `LOCALSTORAGE_DATA_KEY` is immediately deleted.
 *     b) No persistence occurs on subsequent `dataSets` changes.
 * - When toggling FROM disabled TO enabled: current in-memory datasets are
 *   immediately persisted (if within size limit).
 * - The `Clear Data` button also removes persisted data from localStorage.
 *
 * 11. [Async Boot Restore Pipeline — StrictMode-Safe Design]
 * - The restore flow is intentionally self-contained: it does NOT rely on the
 *   separate `'rendering'` phase useEffect for dismissal, because that effect
 *   is triggered by a state change and is subject to StrictMode double-invocation
 *   cancellation races.
 * - `NEEDS_BOOT_RESTORE` is a module-level constant evaluated once at load time.
 * - `isRestoringRef` is initialized to `NEEDS_BOOT_RESTORE` value SYNCHRONOUSLY
 *   during useRef initialization. This prevents the dataSets persistence useEffect
 *   from firing before the restore effect's first `await` and deleting the
 *   localStorage data it needs to read.
 * - Uses a monotonic `restoreRunIdRef` counter for StrictMode safety: each effect
 *   invocation gets a unique ID; stale runs self-abort at every async checkpoint.
 *
 * 12. [Debug Mode]
 * - Activated via `?debug=true` URL query parameter.
 * - Enables verbose console logging throughout the boot-restore pipeline,
 *   yieldToMain, and waitForPaint utility functions.
 * - All debug logs are prefixed with `[DBG]` for easy filtering.
 * - When `?debug=true` is not present, all debug logging is completely inert (no-op).
 *
 * 13. [CSV Export — Three Modes]
 * - Mode depends on `settings.mergeFiles`:
 *
 * - Export and Import are icons, the words in the tooltip (pattern export-import-icons,
 *   owner 2026-12-04): a tray with the arrow down = Export, the arrow up = Import.
 *   `title` (tooltip) and `aria-label` carry the same `<Verb>: <what it does>` text.
 *   The same pair serves the settings JSON in the Config row (`handleExportSettings`,
 *   `handleImportSettings` through the hidden `settingsInputRef` input).
 *
 *   A) Merge Files OFF — one Export icon ("Export: current tab as CSV ...")
 *      → `handleExportTabCSV` exports only the currently visible tab,
 *        using sort + filter state already applied via `isolatedTable`.
 *
 *   B) Merge Files ON — one Export icon that opens a menu (`MenuButton`) of two items:
 *      B1) "One merged CSV" → `handleExportMergedCSV`
 *          Produces ONE combined CSV. Each dataset block is preceded by
 *          a `FILE: <filename>` separator row, followed by its column
 *          headers and visible (sort+filter applied) rows. All rows are
 *          padded to the global max column width so the output remains
 *          a rectangular CSV (RFC 4180 friendly).
 *      B2) "Each file separately" → `handleExportAllCSVFiles`
 *          Triggers one browser download per dataset. Each file contains
 *          its own header row + sort+filtered rows. Filenames use
 *          `<original>_exported.csv` via `makeExportFileName`.
 *
 * - All exported CSV content is RFC 4180 encoded via `escapeCSVField`,
 *   wrapping any field containing commas, quotes, or newlines in double
 *   quotes and escaping internal quotes by doubling them.
 *
 * DESIGN PATTERNS:
 * - Single File Application: Everything is self-contained for easy maintenance.
 * - Custom SVGs inline to avoid dependency bloat; the shared Export and Import
 *   drawings live in `icons.tsx`.
 * ============================================================================
 */

// @ts-ignore
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, ChangeEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ExportIcon, IconButton, ImportIcon } from './icons';
import { MenuButton } from './MenuButton';
import { DARK_QUERY, DEFAULT_THEME_MODE, SETTINGS_KEY, isDarkTheme, nextThemeMode, themeFromSettings, type ThemeMode } from './theme';
import { ThemeButton } from './ThemeButton';

// ============================================================================
// DEBUG SYSTEM
// ============================================================================

/**
 * Debug mode is controlled by the `?debug=true` URL parameter.
 * When active, verbose logs are emitted for boot-restore, paint waiting, etc.
 * When inactive, `dbg()` is a no-op with zero runtime cost.
 */
const DEBUG_ENABLED: boolean = (() => {
    try {
        return new URLSearchParams(window.location.search).get('debug') === 'true';
    } catch { return false; }
})();

/** Conditional debug logger — no-op unless `?debug=true` is in the URL */
function dbg(...args: unknown[]): void {
    if (DEBUG_ENABLED) console.log('[DBG]', ...args);
}

if (DEBUG_ENABLED) {
    console.log('%c[DEBUG MODE ACTIVE]%c Add ?debug=true to URL to enable. Remove to disable.',
        'color: #fff; background: #e11d48; padding: 2px 6px; border-radius: 3px; font-weight: bold;',
        'color: #6b7280;');
}

// ============================================================================
// TYPES
// ============================================================================

type ColumnType = 'string' | 'number' | 'percent' | 'currency' | 'marketcap';

const ALL_COLUMN_TYPES: ColumnType[] = ['string', 'number', 'percent', 'currency', 'marketcap'];

const COLUMN_TYPE_LABELS: Record<ColumnType, string> = {
    string: 'ABC', number: '123', percent: '%', currency: '$', marketcap: 'Cap',
};

const COLUMN_TYPE_COLORS: Record<ColumnType, string> = {
    string: 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300',
    number: 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300',
    percent: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300',
    currency: 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300',
    marketcap: 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300',
};

const NUMERIC_FILTER_TYPES: Set<ColumnType> = new Set(['number', 'percent', 'currency']);

interface AppSettings {
    theme: ThemeMode;
    firstRowIsHeader: boolean;
    mergeFiles: boolean;
    stickyHeaders: boolean;
    rememberData: boolean; // Persist imported datasets to localStorage across reloads
    columnCustomNames: Record<number, string>;
    columnTypeOverrides: Record<number, ColumnType>;
    /** Columns anchored by the user: they stay in place and stick to the left edge on horizontal scroll.
     *  Merge view shares one set (its blocks share columns), tab view keeps one set per file name */
    pinnedColumns: number[];
    pinnedColumnsByFile: Record<string, number[]>;
    /** Persisted column filter expressions, keyed by column index */
    columnFilters: Record<number, string>;
    /** Persisted global sort state */
    sortState: SortState;
}

interface DataSet { fileName: string; data: string[][]; }
interface SortState { columnIndex: number | null; direction: 'asc' | 'desc'; }

interface LoadingState {
    active: boolean;
    /**
     * Phase values:
     * - 'idle'      : No loading in progress.
     * - 'parsing'   : Reading and parsing CSV files from disk.
     * - 'rendering' : Data committed to state; waiting for browser paint before dismissing spinner.
     * - 'restoring' : Boot-time async restore from localStorage. The boot-restore useEffect
     *                 owns this phase end-to-end and dismisses the spinner itself after painting.
     *                 It never transitions to 'rendering' to avoid StrictMode cancellation races.
     */
    phase: 'idle' | 'parsing' | 'rendering' | 'restoring';
    current: number;
    total: number;
    fileName: string;
}

// --- FILTER TYPES ---

interface StringFilterCondition { type: 'string'; value: string; negated: boolean; }
interface NumericFilterCondition { type: 'numeric'; value: number; operator: '=' | '!=' | '>' | '>=' | '<' | '<='; }
type FilterCondition = StringFilterCondition | NumericFilterCondition;
interface FilterExpression { orGroups: FilterCondition[][]; }

// ============================================================================
// CONSTANTS
// ============================================================================

/** localStorage key for persisted app settings (theme, toggles, column overrides, filters, etc.) */
const LOCALSTORAGE_SETTINGS_KEY = SETTINGS_KEY;

/** localStorage key for persisted dataset content (when rememberData is enabled) */
const LOCALSTORAGE_DATA_KEY = 'csvViewer_datasets';

/**
 * Maximum allowed size in megabytes for persisted dataset JSON in localStorage.
 * Most browsers allow 5-10MB total for localStorage per origin.
 * We reserve ~1MB for settings and other keys, so data gets the rest.
 * If serialized data exceeds this, the write is silently skipped with a console warning.
 */
const LOCALSTORAGE_MAX_DATA_MB = 4;

const DEFAULT_SETTINGS: AppSettings = {
    theme: DEFAULT_THEME_MODE,
    firstRowIsHeader: false,
    mergeFiles: false,
    stickyHeaders: true,
    rememberData: true,
    columnCustomNames: {},
    columnTypeOverrides: {},
    pinnedColumns: [],
    pinnedColumnsByFile: {},
    columnFilters: {},
    sortState: { columnIndex: null, direction: 'asc' },
};

const DEFAULT_LOADING_STATE: LoadingState = { active: false, phase: 'idle', current: 0, total: 0, fileName: '' };
const DEFAULT_SORT_STATE: SortState = { columnIndex: null, direction: 'asc' };
const EXPENSIVE_TOGGLE_ROW_THRESHOLD = 500;
const TYPE_DETECTION_SAMPLE_SIZE = 20;
const LAYOUT_RESTRUCTURING_KEYS: Set<keyof AppSettings> = new Set(['mergeFiles', 'firstRowIsHeader']);
/** Merge view renders every column at a fixed width (Tailwind w-[180px]), so pinned offsets are multiples of it */
const MERGE_COLUMN_WIDTH = 180;
const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * Debounce delay in milliseconds for filter input.
 * Recommended range: 150–400ms. Default: 250ms.
 */
const FILTER_DEBOUNCE_MS = 250;

// ============================================================================
// BOOT-RESTORE DETECTION (evaluated once at module load)
// ============================================================================

/**
 * Synchronously determines at module load whether a boot-restore is needed.
 * This value is used to:
 *  1. Pre-activate the restoring spinner in loadingState initializer.
 *  2. Pre-set isRestoringRef to prevent the persist effect from clearing data.
 *  3. Gate the boot-restore useEffect.
 */
const NEEDS_BOOT_RESTORE: boolean = (() => {
    try {
        let rememberEnabled = DEFAULT_SETTINGS.rememberData;
        const savedSettings = localStorage.getItem(LOCALSTORAGE_SETTINGS_KEY);
        if (savedSettings) {
            const parsed = JSON.parse(savedSettings);
            if (typeof parsed.rememberData === 'boolean') rememberEnabled = parsed.rememberData;
        }
        if (!rememberEnabled) return false;
        const raw = localStorage.getItem(LOCALSTORAGE_DATA_KEY);
        return raw !== null && raw.length > 10;
    } catch { return false; }
})();

dbg('NEEDS_BOOT_RESTORE =', NEEDS_BOOT_RESTORE);

// ============================================================================
// CSV PARSING
// ============================================================================

/** RFC 4180 split of the whole text into rows: quoted fields may contain commas, "" and newlines. */
function parseCSVText(text: string): string[][] {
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
function maxRowLength(rows: readonly (readonly unknown[])[], min = 0): number {
    let max = min;
    for (const row of rows) if (row.length > max) max = row.length;
    return max;
}

function extractValidTableData(rawText: string): string[][] {
    const parsedLines = parseCSVText(rawText).filter(row => row.some(cell => cell !== ''));
    if (parsedLines.length === 0) return [];
    const colCounts: Record<number, number> = {};
    parsedLines.forEach(row => { if (row.length >= 2) colCounts[row.length] = (colCounts[row.length] || 0) + 1; });
    let targetColLength = 0, maxOccurrences = 0;
    for (const [lengthStr, count] of Object.entries(colCounts)) {
        if (count > maxOccurrences) { maxOccurrences = count; targetColLength = parseInt(lengthStr, 10); }
    }
    if (targetColLength === 0) targetColLength = maxRowLength(parsedLines);
    // Rows one field shorter belong to the table too: Fidelity data rows end with a comma, so the
    // header has one field less than every data row and used to be dropped. Rows are padded, never cut
    const tableData: string[][] = [];
    let isRecording = false;
    for (const row of parsedLines) {
        // one wider row inside the table is kept (an unquoted comma), but a wider preamble line never starts it
        const fits = row.length >= Math.max(2, targetColLength - 1) && row.length <= targetColLength + (isRecording ? 1 : 0);
        if (fits) {
            isRecording = true;
            tableData.push(row);
        } else if (isRecording && row.length < targetColLength - 1) { break; }
    }
    if (tableData.length === 0) return parsedLines;
    let width = maxRowLength(tableData);
    // a trailing column that is empty in every row (the trailing comma) is not a column
    while (width > 1 && tableData.every(r => (r[width - 1] ?? '') === '')) width--;
    return tableData.map(r => (r.length >= width ? r.slice(0, width) : [...r, ...Array.from({ length: width - r.length }, () => '')]));
}

// ============================================================================
// COLUMN TYPE DETECTION & VALUE EXTRACTION
// ============================================================================

const TYPE_PATTERNS: { type: ColumnType; pattern: RegExp }[] = [
    { type: 'marketcap', pattern: /\$[\d,.]+\s*[KMBT]/i },
    { type: 'percent', pattern: /^[+-]?[\d,.]+\s*%$/ },
    { type: 'currency', pattern: /^[+(-]*\$-?[\d,.]+\)?$/ },
    { type: 'number', pattern: /^[+-]?[\d,]+\.?\d*$/ },
];

function detectColumnTypeFrom(rows: string[][], colIndex: number, start: number): ColumnType {
    const samples: string[] = [];
    for (let i = start; i < rows.length && samples.length < TYPE_DETECTION_SAMPLE_SIZE; i++) {
        const val = (rows[i][colIndex] || '').trim();
        if (val !== '' && val !== '--' && val !== 'N/A' && val !== 'n/a') samples.push(val);
    }
    if (samples.length === 0) return 'string';
    const threshold = samples.length * 0.6;
    for (const { type, pattern } of TYPE_PATTERNS) {
        if (samples.filter(s => pattern.test(s)).length >= threshold) return type;
    }
    return 'string';
}

// With "1st Row = Header" off, row 0 is the header text and outvotes sparse columns
// (one value plus "--" everywhere else), so retry without it before giving up
function detectColumnType(rows: string[][], colIndex: number): ColumnType {
    const type = detectColumnTypeFrom(rows, colIndex, 0);
    return type === 'string' && rows.length > 1 ? detectColumnTypeFrom(rows, colIndex, 1) : type;
}

const SUFFIX_MULTIPLIERS: Record<string, number> = { 'K': 1e3, 'M': 1e6, 'B': 1e9, 'T': 1e12 };

function extractSortValue(cellValue: string, colType: ColumnType): number | string | null {
    const trimmed = cellValue.trim();
    if (trimmed === '' || trimmed === '--' || trimmed === 'N/A' || trimmed === 'n/a') return null;
    switch (colType) {
        case 'number': { const n = parseFloat(trimmed.replace(/,/g, '')); return isNaN(n) ? null : n; }
        case 'percent': { const n = parseFloat(trimmed.replace(/%/g, '').replace(/,/g, '')); return isNaN(n) ? null : n; }
        case 'currency': {
            let c = trimmed.replace(/[$,\s]/g, '');
            const neg = /^\(.*\)$/.test(trimmed) || trimmed.includes('-');
            c = c.replace(/[()+-]/g, '');
            const n = parseFloat(c); if (isNaN(n)) return null;
            return neg ? -n : n;
        }
        case 'marketcap': {
            const m = trimmed.match(/\$([\d,.]+)\s*([KMBT])/i);
            if (m) { const b = parseFloat(m[1].replace(/,/g, '')); return isNaN(b) ? null : b * (SUFFIX_MULTIPLIERS[m[2].toUpperCase()] || 1); }
            const f = trimmed.match(/\$([\d,.]+)/);
            if (f) { const n = parseFloat(f[1].replace(/,/g, '')); return isNaN(n) ? null : n; }
            return null;
        }
        default: return trimmed;
    }
}

function extractNumericValue(cellValue: string, colType: ColumnType): number | null {
    const v = extractSortValue(cellValue, colType);
    if (typeof v === 'number') return v;
    return null;
}

function getComparator(colIndex: number, direction: 'asc' | 'desc', colType: ColumnType): (a: string[], b: string[]) => number {
    const m = direction === 'asc' ? 1 : -1;
    return (a, b) => {
        const aV = extractSortValue(a[colIndex] || '', colType);
        const bV = extractSortValue(b[colIndex] || '', colType);
        if (aV === null && bV === null) return 0;
        if (aV === null) return 1;
        if (bV === null) return -1;
        if (colType === 'string') return m * naturalCollator.compare(aV as string, bV as string);
        return m * ((aV as number) - (bV as number));
    };
}

// ============================================================================
// FILTER ENGINE
// ============================================================================

/**
 * In numeric mode a comma between a digit and exactly three digits is a thousands separator (>1,000),
 * not OR; write "10, 100" (with a space) for 10 OR 100.
 */
function tokenizeFilterInput(input: string, numeric: boolean = false): string[] {
    if (numeric) input = input.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
    const tokens: string[] = [];
    let i = 0;
    const len = input.length;
    while (i < len) {
        if (input[i] === ' ' || input[i] === '\t') { i++; continue; }
        if (input[i] === ',') { tokens.push(','); i++; continue; }
        let token = '';
        if (input[i] === '!' && i + 1 < len) {
            if (input[i + 1] === '"' || input[i + 1] === "'") { token = '!'; i++; }
            else { token = '!'; i++; while (i < len && input[i] !== ' ' && input[i] !== '\t' && input[i] !== ',') { token += input[i]; i++; } tokens.push(token); continue; }
        }
        if (input[i] === '"' || input[i] === "'") {
            const quote = input[i]; i++;
            while (i < len && input[i] !== quote) { token += input[i]; i++; }
            if (i < len) i++;
            tokens.push(token); continue;
        }
        while (i < len && input[i] !== ' ' && input[i] !== '\t' && input[i] !== ',') { token += input[i]; i++; }
        if (token) tokens.push(token);
    }
    return tokens;
}

function parseStringToken(token: string): StringFilterCondition {
    const negated = token.startsWith('!');
    return { type: 'string', value: (negated ? token.slice(1) : token).toLowerCase(), negated };
}

const NUMERIC_TOKEN_REGEX = /^(!?)(>=|<=|!=|>|<|=)?\$?(-?[\d,.]+)%?$/;

function parseNumericToken(token: string): NumericFilterCondition | null {
    const match = token.match(NUMERIC_TOKEN_REGEX);
    if (!match) return null;
    const [, negPrefix, operatorStr, numStr] = match;
    const value = parseFloat(numStr.replace(/,/g, ''));
    if (isNaN(value)) return null;
    let operator: NumericFilterCondition['operator'];
    if (operatorStr) {
        if (negPrefix === '!') {
            const inv: Record<string, NumericFilterCondition['operator']> = { '>': '<=', '>=': '<', '<': '>=', '<=': '>', '=': '!=', '!=': '=' };
            operator = inv[operatorStr] || '=';
        } else { operator = operatorStr as NumericFilterCondition['operator']; }
    } else { operator = negPrefix === '!' ? '!=' : '='; }
    return { type: 'numeric', value, operator };
}

function parseFilterExpression(input: string, colType: ColumnType): FilterExpression | null {
    const trimmed = input.trim();
    if (trimmed === '') return null;
    const isNumericMode = NUMERIC_FILTER_TYPES.has(colType);
    const tokens = tokenizeFilterInput(trimmed, isNumericMode);
    if (tokens.length === 0) return null;
    const orGroups: FilterCondition[][] = [];
    let currentGroup: FilterCondition[] = [];
    for (const token of tokens) {
        if (token === ',') { if (currentGroup.length > 0) { orGroups.push(currentGroup); currentGroup = []; } continue; }
        const condition: FilterCondition = (isNumericMode && parseNumericToken(token)) || parseStringToken(token);
        if (condition.type === 'string' && condition.value === '') continue;
        currentGroup.push(condition);
    }
    if (currentGroup.length > 0) orGroups.push(currentGroup);
    return orGroups.length > 0 ? { orGroups } : null;
}

function matchesFilter(cellValue: string, filter: FilterExpression, colType: ColumnType): boolean {
    const cellLower = cellValue.toLowerCase();
    const cellNumeric = NUMERIC_FILTER_TYPES.has(colType) ? extractNumericValue(cellValue, colType) : null;
    return filter.orGroups.some(group => group.every(condition => {
        if (condition.type === 'string') { const c = cellLower.includes(condition.value); return condition.negated ? !c : c; }
        if (condition.type === 'numeric') {
            if (cellNumeric === null) return condition.operator === '!=';
            switch (condition.operator) {
                case '=': return cellNumeric === condition.value;
                case '!=': return cellNumeric !== condition.value;
                case '>': return cellNumeric > condition.value;
                case '>=': return cellNumeric >= condition.value;
                case '<': return cellNumeric < condition.value;
                case '<=': return cellNumeric <= condition.value;
                default: return false;
            }
        }
        return false;
    }));
}

function applyFilters(rows: string[][], filters: Record<number, string>, getColType: (colIndex: number) => ColumnType): string[][] {
    const parsed: { colIndex: number; expression: FilterExpression; colType: ColumnType }[] = [];
    for (const [s, f] of Object.entries(filters)) {
        const ci = parseInt(s, 10); const ct = getColType(ci); const ex = parseFilterExpression(f, ct);
        if (ex) parsed.push({ colIndex: ci, expression: ex, colType: ct });
    }
    const width = maxRowLength(rows);
    const usable = parsed.filter(({ colIndex }) => colIndex < width);
    if (usable.length === 0) return rows;
    return rows.filter(row => usable.every(({ colIndex, expression, colType }) => matchesFilter(row[colIndex] || '', expression, colType)));
}

// ============================================================================
// CSV EXPORT HELPERS
// ============================================================================

function buildCSVLine(cells: string[]): string {
    return cells.map(cell => escapeCSVField(cell || '')).join(',');
}

/**
 * Converts arbitrary CSV rows into a CSV string without injecting a separate header row.
 * Useful for merged exports where filename separator rows are part of the output.
 */
function buildCSVStringFromRows(rows: string[][]): string {
    return rows.map(buildCSVLine).join('\r\n');
}

/**
 * Pads a row to a uniform width so merged exports remain rectangular CSV data.
 */
function padCSVRow(row: string[], width: number): string[] {
    if (row.length >= width) return row.slice(0, width);
    return [...row, ...Array.from({ length: width - row.length }, () => '')];
}

/**
 * Escapes a single CSV field according to RFC 4180.
 * Wraps the field in double quotes if it contains commas, quotes, or newlines.
 * Internal double quotes are escaped by doubling them ("").
 */
function escapeCSVField(field: string): string {
    if (field.includes('"') || field.includes(',') || field.includes('\n') || field.includes('\r')) {
        return '"' + field.replace(/"/g, '""') + '"';
    }
    return field;
}

/**
 * Converts headers and rows into a CSV string.
 */
function buildCSVString(headers: string[], rows: string[][]): string {
    const lines: string[] = [];
    lines.push(buildCSVLine(headers));
    for (const row of rows) {
        lines.push(buildCSVLine(row));
    }
    return lines.join('\r\n');
}

/**
 * Triggers a browser download of the given content as a file.
 */
function downloadFile(content: string, fileName: string, mimeType: string = 'text/csv;charset=utf-8;'): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates an export filename from the original filename.
 * e.g., "data.csv" → "data_exported.csv", "report" → "report_exported.csv"
 */
function makeExportFileName(originalName: string): string {
    const dotIndex = originalName.lastIndexOf('.');
    if (dotIndex > 0) {
        const base = originalName.substring(0, dotIndex);
        const ext = originalName.substring(dotIndex);
        return `${base}_exported${ext}`;
    }
    return `${originalName}_exported.csv`;
}

// ============================================================================
// DATA PERSISTENCE HELPERS
// ============================================================================

/**
 * Attempts to save datasets to localStorage.
 * Returns true if successful, false if data exceeds size limit or write fails.
 */
const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const columnIndexes = (v: unknown): number[] => (Array.isArray(v)
    ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && x >= 0))].sort((a, b) => a - b)
    : []);

/** Settings from localStorage or an imported file: every field is checked, a bad one falls back to the default. */
function sanitizeSettings(raw: unknown): AppSettings {
    const s = isPlainObject(raw) ? raw : {};
    const bool = (key: 'firstRowIsHeader' | 'mergeFiles' | 'stickyHeaders' | 'rememberData') =>
        (typeof s[key] === 'boolean' ? s[key] : DEFAULT_SETTINGS[key]) as boolean;
    const strings = (v: unknown) => (isPlainObject(v)
        ? Object.fromEntries(Object.entries(v).filter(([k, x]) => /^\d+$/.test(k) && typeof x === 'string'))
        : {}) as Record<number, string>;
    const types = isPlainObject(s.columnTypeOverrides)
        ? Object.fromEntries(Object.entries(s.columnTypeOverrides).filter(([k, x]) => /^\d+$/.test(k) && ALL_COLUMN_TYPES.includes(x as ColumnType)))
        : {};
    const sort = isPlainObject(s.sortState) ? s.sortState : {};
    return {
        theme: themeFromSettings(s),
        firstRowIsHeader: bool('firstRowIsHeader'),
        mergeFiles: bool('mergeFiles'),
        stickyHeaders: bool('stickyHeaders'),
        rememberData: bool('rememberData'),
        columnCustomNames: strings(s.columnCustomNames),
        columnTypeOverrides: types as Record<number, ColumnType>,
        pinnedColumns: columnIndexes(s.pinnedColumns),
        pinnedColumnsByFile: isPlainObject(s.pinnedColumnsByFile)
            ? Object.fromEntries(Object.entries(s.pinnedColumnsByFile).map(([k, v]) => [k, columnIndexes(v)]).filter(([, v]) => v.length > 0))
            : {},
        columnFilters: strings(s.columnFilters),
        sortState: {
            columnIndex: typeof sort.columnIndex === 'number' && Number.isInteger(sort.columnIndex) && sort.columnIndex >= 0 ? sort.columnIndex : null,
            direction: sort.direction === 'desc' ? 'desc' : 'asc',
        },
    };
}

function persistDataSets(dataSets: DataSet[]): boolean {
    try {
        const json = JSON.stringify(dataSets);
        const sizeMB = new Blob([json]).size / (1024 * 1024);
        if (sizeMB > LOCALSTORAGE_MAX_DATA_MB) {
            console.warn(
                `[RememberData] Dataset size (${sizeMB.toFixed(2)}MB) exceeds limit (${LOCALSTORAGE_MAX_DATA_MB}MB). ` +
                `Data will NOT be persisted. Consider clearing old data or disabling Remember Data.`
            );
            clearPersistedDataSets();
            return false;
        }
        localStorage.setItem(LOCALSTORAGE_DATA_KEY, json);
        return true;
    } catch (err) {
        console.warn('[RememberData] Failed to persist datasets to localStorage:', err);
        clearPersistedDataSets();
        return false;
    }
}

/**
 * Loads persisted datasets from localStorage.
 * Returns the parsed array or null if nothing stored / parse fails.
 */
function loadPersistedDataSets(): DataSet[] | null {
    try {
        const raw = localStorage.getItem(LOCALSTORAGE_DATA_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        // A damaged or foreign record (e.g. {"dataSets": "x"}) must not reach the table code: check the DataSet shape
        const valid = Array.isArray(parsed) && parsed.length > 0 && parsed.every((d: any) =>
            d && typeof d.fileName === 'string' && Array.isArray(d.data) && d.data.every((row: unknown) => Array.isArray(row)));
        if (valid) return parsed as DataSet[];
        if (parsed !== null) console.warn('[RememberData] Ignoring persisted datasets with an unexpected shape');
        return null;
    } catch (err) {
        console.warn('[RememberData] Failed to load persisted datasets:', err);
        return null;
    }
}

/**
 * Removes persisted datasets from localStorage.
 */
function clearPersistedDataSets(): void {
    try { localStorage.removeItem(LOCALSTORAGE_DATA_KEY); } catch { /* ignore */ }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/** Debug-instrumented yield to main thread */
function yieldToMain(label?: string): Promise<void> {
    const tag = label ? `yieldToMain(${label})` : 'yieldToMain';
    dbg(`${tag} — scheduling setTimeout`);
    return new Promise(r => setTimeout(() => {
        dbg(`${tag} — setTimeout fired`);
        r();
    }, 0));
}

function readFileAsText(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.onerror = () => reject(new Error(`Failed to read: ${file.name}`));
        reader.readAsText(file);
    });
}

/** Debug-instrumented double-rAF paint waiter */
function waitForPaint(label?: string): Promise<void> {
    const tag = label ? `waitForPaint(${label})` : 'waitForPaint';
    dbg(`${tag} — scheduling rAF 1`);
    return new Promise(r => requestAnimationFrame(() => {
        dbg(`${tag} — rAF 1 fired, scheduling rAF 2`);
        requestAnimationFrame(() => {
            dbg(`${tag} — rAF 2 fired — paint assumed complete`);
            r();
        });
    }));
}

function getTotalRowCount(dataSets: DataSet[]): number {
    return dataSets.reduce((sum, ds) => sum + ds.data.length, 0);
}

// ============================================================================
// LOADING OVERLAY
// ============================================================================

const LoadingOverlay: React.FC<{ state: LoadingState }> = ({ state }) => {
    if (!state.active) return null;

    const isParsing = state.phase === 'parsing';
    const isRendering = state.phase === 'rendering';
    const isRestoring = state.phase === 'restoring';

    const progressFraction = isRendering || isRestoring
        ? 1
        : state.total > 0 ? Math.max(state.current / state.total, 0) : 0;
    const progressPercent = Math.round(progressFraction * 100);

    return (
        <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-sm animate-[fadeIn_0.15s_ease-out]" aria-live="polite" role="status">
            <div className="flex flex-col items-center gap-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl px-10 py-8 min-w-[280px] max-w-[380px]">
                <div className="relative flex items-center justify-center w-20 h-20">
                    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 80 80" fill="none"><circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="6" className="text-slate-200 dark:text-slate-700" /></svg>
                    <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 80 80" fill="none"><circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 34}`} strokeDashoffset={`${2 * Math.PI * 34 * (1 - progressFraction)}`} className="text-blue-500 dark:text-blue-400" style={{ transition: 'stroke-dashoffset 0.35s cubic-bezier(0.4,0,0.2,1)' }} /></svg>
                    <svg className="absolute inset-0 w-full h-full animate-spin" viewBox="0 0 80 80" fill="none" style={{ animationDuration: '1.1s' }}><circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray="20 193" className="text-blue-400/60 dark:text-blue-300/50" /></svg>
                    <div className="relative z-10 flex items-center justify-center w-11 h-11 rounded-full bg-blue-50 dark:bg-blue-950/60 animate-pulse" style={{ animationDuration: '1.6s' }}>
                        {isParsing
                            ? <svg className="w-5 h-5 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                            : isRestoring
                                ? <svg className="w-5 h-5 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2 1 3 3 3h10c2 0 3-1 3-3V7M4 7h16M9 3h6" /></svg>
                                : <svg className="w-5 h-5 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18M10 3v18M14 3v18" /></svg>
                        }
                    </div>
                </div>
                <div className="flex flex-col items-center gap-1.5 text-center">
                    <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                        {isParsing ? 'Processing Files…' : isRestoring ? 'Restoring Data…' : 'Rendering Table…'}
                    </p>
                    {isParsing && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse" />{state.current} of {state.total} parsed
                        </span>
                    )}
                    {isRestoring && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-500 dark:bg-purple-400 animate-pulse" />Loading saved data…
                        </span>
                    )}
                    {isRendering && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse" />Building DOM layout…
                        </span>
                    )}
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-300 ease-out ${isRendering ? 'bg-amber-500 dark:bg-amber-400 animate-pulse' : isRestoring ? 'bg-purple-500 dark:bg-purple-400 animate-pulse' : 'bg-blue-500 dark:bg-blue-400'}`} style={{ width: `${progressPercent}%` }} />
                </div>
                {isParsing && state.fileName && <p className="text-xs text-slate-400 dark:text-slate-500 max-w-full truncate text-center font-mono" title={state.fileName}>{state.fileName}</p>}
                {(isRendering || isRestoring) && <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center leading-snug">Large tables may take a moment to paint.<br />The spinner will dismiss after the browser finishes.</p>}
            </div>
        </div>
    );
};

// ============================================================================
// INLINE HEADER EDITOR
// ============================================================================

const InlineHeaderEditor: React.FC<{
    value: string; onChange: (v: string) => void; onSave: () => void; onCancel: () => void; isMergeView?: boolean;
}> = ({ value, onChange, onSave, onCancel, isMergeView = false }) => {
    const cancelledRef = useRef(false);
    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') onSave(); else if (e.key === 'Escape') { cancelledRef.current = true; onCancel(); } };
    const handleBlur = () => { if (cancelledRef.current) { cancelledRef.current = false; return; } onSave(); };
    return (
        <div className="flex items-center gap-1 w-full">
            <input type="text" value={value} onChange={e => onChange(e.target.value)} onBlur={handleBlur} onKeyDown={handleKeyDown} className={`bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 px-2 rounded border border-blue-500 focus:outline-none text-xs font-normal flex-1 min-w-0 ${isMergeView ? 'py-0.5' : 'py-1'}`} autoFocus />
            <button onMouseDown={e => e.preventDefault()} onClick={onSave} className="shrink-0 p-0.5 rounded text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/40 transition-colors" title="Save (Enter)"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg></button>
            <button onMouseDown={e => { e.preventDefault(); cancelledRef.current = true; }} onClick={onCancel} className="shrink-0 p-0.5 rounded text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors" title="Cancel (Esc)"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg></button>
        </div>
    );
};

// ============================================================================
// FILTER INPUT COMPONENT (with debounce)
// ============================================================================

const ColumnFilterInput: React.FC<{
    colIndex: number;
    filterValue: string;
    colType: ColumnType;
    onFilterChange: (colIndex: number, value: string) => void;
}> = ({ colIndex, filterValue, colType, onFilterChange }) => {
    const [localValue, setLocalValue] = useState(filterValue);
    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => { setLocalValue(filterValue); }, [filterValue]);
    useEffect(() => { return () => { if (debounceTimerRef.current !== null) clearTimeout(debounceTimerRef.current); }; }, []);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newValue = e.target.value;
        setLocalValue(newValue);
        if (debounceTimerRef.current !== null) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => { onFilterChange(colIndex, newValue); debounceTimerRef.current = null; }, FILTER_DEBOUNCE_MS);
    };

    const handleClear = () => {
        if (debounceTimerRef.current !== null) { clearTimeout(debounceTimerRef.current); debounceTimerRef.current = null; }
        setLocalValue('');
        onFilterChange(colIndex, '');
    };

    const isActive = localValue.trim() !== '';
    const isNumeric = NUMERIC_FILTER_TYPES.has(colType);
    const placeholder = isNumeric ? '>10 <50, =22' : 'filter…';

    return (
        <div className={`flex items-center gap-0.5 w-full mt-1 transition-opacity ${isActive ? 'opacity-100' : 'opacity-0 group-hover/header:opacity-100'}`}>
            <svg className={`w-3 h-3 shrink-0 ${isActive ? 'text-blue-500 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            <input type="text" value={localValue} onChange={handleInputChange} placeholder={placeholder}
                   className={`w-full min-w-0 text-[10px] px-1 py-0.5 rounded font-normal bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500 ${isActive ? 'border border-blue-400 dark:border-blue-600 text-slate-800 dark:text-slate-200' : 'border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-400'}`}
                   title={isNumeric ? 'Numeric filter: =, !=, >, >=, <, <=. Space=AND, Comma=OR.' : 'Text filter: space=AND, comma=OR, !=NOT, "quotes"=phrase.'} />
            {isActive && (
                <button onClick={handleClear} className="shrink-0 p-0.5 rounded text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors" title="Clear filter">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
            )}
        </div>
    );
};

// ============================================================================
// COLUMN HEADER COMPONENT
// ============================================================================

const ColumnHeader: React.FC<{
    header: string; colIndex: number; fileIndex: number;
    sortState: SortState; colType: ColumnType;
    isEditing: boolean; editValue: string; filterValue: string;
    onEditChange: (v: string) => void; onEditStart: () => void;
    onEditSave: () => void; onEditCancel: () => void;
    onSort: (col: number, dir: 'asc' | 'desc') => void;
    onTypeChange: (col: number, t: ColumnType) => void;
    onFilterChange: (col: number, value: string) => void;
    isPinned: boolean;
    onTogglePin: (col: number) => void;
    isMergeView?: boolean;
}> = ({
          header, colIndex, sortState, colType, isEditing, editValue, filterValue,
          onEditChange, onEditStart, onEditSave, onEditCancel,
          onSort, onTypeChange, onFilterChange, isPinned, onTogglePin, isMergeView = false,
      }) => {
    const isActiveSort = sortState.columnIndex === colIndex;
    const isAsc = isActiveSort && sortState.direction === 'asc';
    const isDesc = isActiveSort && sortState.direction === 'desc';

    if (isEditing) return <InlineHeaderEditor value={editValue} onChange={onEditChange} onSave={onEditSave} onCancel={onEditCancel} isMergeView={isMergeView} />;

    return (
        <div className="flex flex-col w-full group/header">
            <div className="flex items-center justify-between gap-1 w-full">
                <div className="flex flex-col shrink-0 -my-1 opacity-0 group-hover/header:opacity-100 transition-opacity">
                    <button onClick={() => onSort(colIndex, 'asc')} className={`p-0 leading-none transition-colors ${isAsc ? 'text-blue-600 dark:text-blue-400' : 'text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400'}`} title="Sort Ascending">
                        <svg className="w-3 h-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 2L10 8H2L6 2Z" /></svg>
                    </button>
                    <button onClick={() => onSort(colIndex, 'desc')} className={`p-0 leading-none transition-colors ${isDesc ? 'text-blue-600 dark:text-blue-400' : 'text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400'}`} title="Sort Descending">
                        <svg className="w-3 h-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 10L2 4H10L6 10Z" /></svg>
                    </button>
                </div>
                <button onClick={e => { e.stopPropagation(); onTogglePin(colIndex); }}
                        className={`shrink-0 p-0.5 transition-all ${isPinned ? 'text-blue-600 dark:text-blue-400 opacity-100' : 'text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 opacity-40 group-hover/header:opacity-100'}`}
                        title={isPinned ? 'Unpin column' : 'Pin column (stays visible on horizontal scroll)'}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M12 22V8" /><path d="M5 12H2a10 10 0 0 0 20 0h-3" /><circle cx="12" cy="5" r="3" /></svg>
                </button>
                <span className={`truncate flex-1 ${isMergeView ? '' : 'font-semibold'}`}>{header}</span>
                <button onClick={e => { e.stopPropagation(); const i = ALL_COLUMN_TYPES.indexOf(colType); onTypeChange(colIndex, ALL_COLUMN_TYPES[(i + 1) % ALL_COLUMN_TYPES.length]); }}
                        className={`shrink-0 px-1.5 py-0 rounded text-[9px] font-bold leading-4 tracking-wide transition-all cursor-pointer border border-transparent hover:border-slate-400 dark:hover:border-slate-500 ${isActiveSort ? 'opacity-100' : 'opacity-70 hover:opacity-100'} ${COLUMN_TYPE_COLORS[colType]}`}
                        title={`Column type: ${colType}. Click to cycle.`}>{COLUMN_TYPE_LABELS[colType]}</button>
                <button onClick={onEditStart} className="opacity-0 group-hover/header:opacity-100 text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 transition-all p-0.5 shrink-0" title="Rename Column">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                </button>
                {isActiveSort && (
                    <span className="shrink-0 text-blue-500 dark:text-blue-400">
                        {isAsc ? <svg className="w-3 h-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 2L10 8H2L6 2Z" /></svg>
                            : <svg className="w-3 h-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 10L2 4H10L6 10Z" /></svg>}
                    </span>
                )}
            </div>
            <ColumnFilterInput colIndex={colIndex} filterValue={filterValue} colType={colType} onFilterChange={onFilterChange} />
        </div>
    );
};

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================

const REPO_URL = 'https://github.com/daggerok/csv';

const App: React.FC = () => {
    dbg('App component rendering');

    // -------------------------------------------------------------------------
    // Settings — initialized synchronously (small JSON payload, negligible cost;
    // must be synchronous so the dark/light class is applied before first paint).
    // -------------------------------------------------------------------------
    const [settings, setSettings] = useState<AppSettings>(() => {
        if (typeof window !== 'undefined') {
            // getItem itself throws when storage is blocked (privacy settings, sandboxed frame)
            try {
                const saved = localStorage.getItem(LOCALSTORAGE_SETTINGS_KEY);
                if (saved) return sanitizeSettings(JSON.parse(saved));
            } catch {
                /* ignore */
            }
        }
        return DEFAULT_SETTINGS;
    });

    /**
     * Datasets always start EMPTY — restored asynchronously after first paint.
     * See: "Async Boot Restore" useEffect below.
     */
    const [dataSets, setDataSets] = useState<DataSet[]>([]);

    const [activeTab, setActiveTab] = useState<number>(0);
    const activeTabRef = useRef(0);
    activeTabRef.current = activeTab;

    /**
     * Loading state initializer:
     * If NEEDS_BOOT_RESTORE is true, we pre-activate the spinner synchronously
     * during useState initialization so the very first render already shows
     * the spinner overlay — no flash of empty content.
     */
    const [loadingState, setLoadingState] = useState<LoadingState>(() => {
        if (NEEDS_BOOT_RESTORE) {
            dbg('Init loadingState — pre-activating restoring spinner');
            return { active: true, phase: 'restoring', current: 0, total: 0, fileName: '' };
        }
        return DEFAULT_LOADING_STATE;
    });

    const [sortState, setSortState] = useState<SortState>(() => settings.sortState || DEFAULT_SORT_STATE);
    const [editingHeaderKey, setEditingHeaderKey] = useState<string | null>(null);
    const [editHeaderValue, setEditHeaderValue] = useState<string>('');

    /**
     * Column filters state — initialized from persisted settings.
     * This allows filters to survive page reloads when settings are saved.
     */
    const [columnFilters, setColumnFilters] = useState<Record<number, string>>(() => {
        return settings.columnFilters || {};
    });

    // --- Sync sortState into settings for persistence ---
    useEffect(() => {
        setSettings(prev => {
            const prevSort = prev.sortState || DEFAULT_SORT_STATE;
            if (prevSort.columnIndex === sortState.columnIndex && prevSort.direction === sortState.direction) {
                return prev;
            }
            return { ...prev, sortState };
        });
    }, [sortState]);

    /** Stable ref holding the rememberData flag from the synchronous settings init. */
    const rememberDataRef = useRef<boolean>(settings.rememberData);

    /**
     * Flag set during the boot-restore cycle to suppress the dataSets persistence
     * useEffect from firing and deleting the localStorage data before it's been read.
     *
     * CRITICAL: initialized to `NEEDS_BOOT_RESTORE` (true when restore is needed).
     * This prevents the persist effect from running on the very first render
     * (before the boot-restore effect has even had a chance to fire) and
     * clearing the localStorage data.
     */
    const isRestoringRef = useRef<boolean>(NEEDS_BOOT_RESTORE);

    /** Monotonically increasing counter for StrictMode-safe boot-restore. */
    const restoreRunIdRef = useRef<number>(0);

    const fileInputRef = useRef<HTMLInputElement>(null);
    /** hidden `.json` input behind the settings Import icon (Config row) */
    const settingsInputRef = useRef<HTMLInputElement>(null);

    // -------------------------------------------------------------------------
    // ASYNC BOOT RESTORE
    // -------------------------------------------------------------------------
    useEffect(() => {
        dbg('BootRestore effect fired', {
            NEEDS_BOOT_RESTORE,
            rememberData: rememberDataRef.current,
            isRestoringRef: isRestoringRef.current,
        });

        if (!NEEDS_BOOT_RESTORE) {
            dbg('BootRestore — NEEDS_BOOT_RESTORE is false, skipping');
            return;
        }

        restoreRunIdRef.current += 1;
        const myRunId = restoreRunIdRef.current;
        dbg(`BootRestore run #${myRunId} — starting`);

        const isStale = () => {
            const stale = restoreRunIdRef.current !== myRunId;
            if (stale) dbg(`BootRestore run #${myRunId} — STALE (current is #${restoreRunIdRef.current}), aborting`);
            return stale;
        };

        const restore = async () => {
            dbg(`BootRestore #${myRunId} step 1 — ensuring restoring spinner`);
            setLoadingState({ active: true, phase: 'restoring', current: 0, total: 0, fileName: '' });

            dbg(`BootRestore #${myRunId} step 2 — yieldToMain`);
            await yieldToMain(`restore#${myRunId}-flush`);
            if (isStale()) return;

            dbg(`BootRestore #${myRunId} step 3 — waitForPaint`);
            await waitForPaint(`restore#${myRunId}-spinnerPaint`);
            if (isStale()) return;

            dbg(`BootRestore #${myRunId} step 4 — loadPersistedDataSets`);
            const restored = loadPersistedDataSets();
            dbg(`BootRestore #${myRunId} step 4 result`, {
                found: !!restored,
                count: restored?.length ?? 0,
                firstFileName: restored?.[0]?.fileName ?? 'N/A',
                firstRowCount: restored?.[0]?.data?.length ?? 0,
            });
            if (isStale()) return;

            if (!restored || restored.length === 0) {
                dbg(`BootRestore #${myRunId} — no valid data, dismissing`);
                setLoadingState(DEFAULT_LOADING_STATE);
                isRestoringRef.current = false;
                return;
            }

            dbg(`BootRestore #${myRunId} step 5 — setDataSets (${restored.length} datasets)`);
            setDataSets(restored);

            dbg(`BootRestore #${myRunId} step 6 — yieldToMain (React re-render)`);
            await yieldToMain(`restore#${myRunId}-rerender`);
            if (isStale()) { isRestoringRef.current = false; return; }

            dbg(`BootRestore #${myRunId} step 7 — waitForPaint pass 1`);
            await waitForPaint(`restore#${myRunId}-paint1`);
            if (isStale()) { isRestoringRef.current = false; return; }

            dbg(`BootRestore #${myRunId} step 8 — waitForPaint pass 2`);
            await waitForPaint(`restore#${myRunId}-paint2`);
            if (isStale()) { isRestoringRef.current = false; return; }

            dbg(`BootRestore #${myRunId} step 9 — final yieldToMain + waitForPaint`);
            await yieldToMain(`restore#${myRunId}-final`);
            if (isStale()) { isRestoringRef.current = false; return; }
            await waitForPaint(`restore#${myRunId}-paint3`);
            if (isStale()) { isRestoringRef.current = false; return; }

            dbg(`BootRestore #${myRunId} step 10 — dismissing spinner`);
            setLoadingState(DEFAULT_LOADING_STATE);
            isRestoringRef.current = false;
            dbg(`BootRestore #${myRunId} — DONE ✓`);
        };

        restore().catch(err => {
            console.error(`[BootRestore #${myRunId}] UNCAUGHT ERROR:`, err);
            if (!isStale()) {
                setLoadingState(DEFAULT_LOADING_STATE);
                isRestoringRef.current = false;
            }
        });

        return undefined;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // --- Theme & settings cache sync ---
    useEffect(() => {
        // Blocked storage or a full quota must not stop the theme from applying
        try { localStorage.setItem(LOCALSTORAGE_SETTINGS_KEY, JSON.stringify(settings)); } catch (err) {
            console.warn('[Settings] Failed to persist settings to localStorage:', err);
        }
    }, [settings]);

    // --- Theme: light, dark or system (Auto follows the OS setting live); the inline script of index.html paints the first frame ---
    const [systemDark, setSystemDark] = useState<boolean>(() => {
        try { return window.matchMedia(DARK_QUERY).matches; } catch { return false; }
    });
    useEffect(() => {
        let query: MediaQueryList | null = null;
        try { query = window.matchMedia(DARK_QUERY); } catch { /* no matchMedia: system stays light */ }
        if (!query) return undefined;
        const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
        query.addEventListener('change', on);
        return () => query.removeEventListener('change', on);
    }, []);
    // another tab saved the settings record: follow its theme only (nothing is written for the event itself, and an equal theme changes nothing, so two tabs never ping-pong)
    useEffect(() => {
        const on = (e: StorageEvent) => {
            if (e.key !== LOCALSTORAGE_SETTINGS_KEY) return;
            let raw: unknown = null;
            try { raw = e.newValue ? JSON.parse(e.newValue) : null; } catch { raw = null; }
            const next = themeFromSettings(raw);
            setSettings(prev => (prev.theme === next ? prev : { ...prev, theme: next }));
        };
        window.addEventListener('storage', on);
        return () => window.removeEventListener('storage', on);
    }, []);
    const dark = isDarkTheme(settings.theme, systemDark);
    useLayoutEffect(() => {
        const root = document.documentElement;
        root.classList.toggle('dark', dark);
        root.dataset.themeMode = settings.theme;
        root.style.backgroundColor = dark ? '#0f172a' : '#f8fafc';
        root.style.colorScheme = dark ? 'dark' : 'light';
    }, [dark, settings.theme]);
    // paper is always light
    useEffect(() => {
        const before = () => document.documentElement.classList.remove('dark');
        const after = () => document.documentElement.classList.toggle('dark', dark);
        window.addEventListener('beforeprint', before);
        window.addEventListener('afterprint', after);
        return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
    }, [dark]);

    // --- Sync columnFilters into settings for persistence ---
    useEffect(() => {
        setSettings(prev => {
            /** Only update if the filters actually changed to avoid infinite loops */
            const prevFilters = prev.columnFilters || {};
            const prevKeys = Object.keys(prevFilters);
            const nextKeys = Object.keys(columnFilters);
            if (prevKeys.length === nextKeys.length && nextKeys.every(k => prevFilters[parseInt(k, 10)] === columnFilters[parseInt(k, 10)])) {
                return prev;
            }
            return { ...prev, columnFilters };
        });
    }, [columnFilters]);

    // --- Persist datasets when rememberData is enabled ---
    useEffect(() => {
        if (isRestoringRef.current) {
            dbg('PersistEffect — SKIPPED (isRestoring is true)');
            return;
        }

        if (settings.rememberData) {
            if (dataSets.length > 0) {
                dbg('PersistEffect — persisting', dataSets.length, 'datasets');
                if (!persistDataSets(dataSets)) {
                    alert(`The data is too large to remember (limit: ${LOCALSTORAGE_MAX_DATA_MB}MB): it will not come back after a reload.`);
                }
            } else {
                dbg('PersistEffect — clearing persisted data (empty datasets)');
                clearPersistedDataSets();
            }
        }
    }, [dataSets, settings.rememberData]);

    // --- Paint detection for rendering phase (CSV import & settings toggles ONLY) ---
    useEffect(() => {
        if (loadingState.phase !== 'rendering') return;
        dbg('RenderingEffect — phase is rendering, waiting for paint');
        let cancelled = false;
        const go = async () => {
            await waitForPaint('renderingEffect-1');
            await waitForPaint('renderingEffect-2');
            if (!cancelled) {
                dbg('RenderingEffect — dismissing spinner');
                setLoadingState(DEFAULT_LOADING_STATE);
            } else {
                dbg('RenderingEffect — cancelled before dismiss');
            }
        };
        go();
        return () => {
            dbg('RenderingEffect — cleanup');
            cancelled = true;
        };
    }, [loadingState.phase]);

    const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
        setSettings(prev => ({ ...prev, [key]: value }));

    const updateSettingWithSpinner = useCallback(async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
        const totalRows = getTotalRowCount(dataSets);
        if (LAYOUT_RESTRUCTURING_KEYS.has(key) && totalRows >= EXPENSIVE_TOGGLE_ROW_THRESHOLD) {
            setLoadingState({ active: true, phase: 'rendering', current: 0, total: 0, fileName: '' });
            await yieldToMain();
        }
        setSettings(prev => ({ ...prev, [key]: value }));
    }, [dataSets]);

    const handleToggleRememberData = useCallback((enabled: boolean) => {
        rememberDataRef.current = enabled;
        setSettings(prev => ({ ...prev, rememberData: enabled }));
        if (enabled) {
            if (dataSets.length > 0) {
                const success = persistDataSets(dataSets);
                if (!success) {
                    alert(
                        `Dataset is too large to persist (limit: ${LOCALSTORAGE_MAX_DATA_MB}MB). ` +
                        `The setting will stay enabled for smaller future imports.`
                    );
                }
            }
        } else {
            clearPersistedDataSets();
        }
    }, [dataSets]);

    const handleResetSettings = useCallback(async () => {
        if (getTotalRowCount(dataSets) >= EXPENSIVE_TOGGLE_ROW_THRESHOLD) {
            setLoadingState({ active: true, phase: 'rendering', current: 0, total: 0, fileName: '' });
            await yieldToMain();
        }
        rememberDataRef.current = DEFAULT_SETTINGS.rememberData;
        setSettings(DEFAULT_SETTINGS);
        setSortState(DEFAULT_SORT_STATE);
        setColumnFilters({});
        if (DEFAULT_SETTINGS.rememberData && dataSets.length > 0) persistDataSets(dataSets);
        else clearPersistedDataSets();
    }, [dataSets]);

    const handleExportSettings = () => {
        const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'csv_viewer_settings.json'; a.click();
        URL.revokeObjectURL(url);
    };

    const handleImportSettings = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const imported = JSON.parse(event.target?.result as string);
                if (imported && typeof imported === 'object') {
                    if (getTotalRowCount(dataSets) >= EXPENSIVE_TOGGLE_ROW_THRESHOLD) {
                        setLoadingState({ active: true, phase: 'rendering', current: 0, total: 0, fileName: '' });
                        await yieldToMain();
                    }

                    const newSettings: AppSettings = sanitizeSettings(imported);

                    rememberDataRef.current = newSettings.rememberData;
                    setSettings(newSettings);
                    setColumnFilters(newSettings.columnFilters || {});
                    setSortState(newSettings.sortState || DEFAULT_SORT_STATE);

                    if (!newSettings.rememberData) clearPersistedDataSets();
                }
            } catch { alert("Invalid JSON format"); }
        };
        reader.readAsText(file);
        e.target.value = '';
    }, [dataSets]);

    const handleTriggerFileInput = () => fileInputRef.current?.click();

    const processFilesAsync = useCallback(async (files: File[]) => {
        setLoadingState({ active: true, phase: 'parsing', current: 0, total: files.length, fileName: '' });
        await yieldToMain();
        const newResults: DataSet[] = [];
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            setLoadingState(prev => ({ ...prev, fileName: file.name }));
            await yieldToMain();
            try {
                const rawText = await readFileAsText(file);
                await yieldToMain();
                const cleanedData = extractValidTableData(rawText);
                newResults.push({ fileName: file.name, data: cleanedData });
            } catch (err) { console.error(`Error processing ${file.name}:`, err); }
            setLoadingState(prev => ({ ...prev, current: i + 1 }));
            await yieldToMain();
        }
        setLoadingState(prev => ({ ...prev, phase: 'rendering', fileName: '' }));
        await yieldToMain();
        setDataSets(prev => {
            const next = [...prev, ...newResults].sort((a, b) => naturalCollator.compare(a.fileName, b.fileName));
            const open = prev[activeTabRef.current]?.fileName;
            const keep = open === undefined ? -1 : next.findIndex(d => d.fileName === open);
            if (keep >= 0) setActiveTab(keep);
            return next;
        });
    }, []);

    const handleFileUpload = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files; if (!files || files.length === 0) return;
        const fileArray = Array.from(files);
        e.target.value = '';
        processFilesAsync(fileArray).catch(err => {
            console.error('Unexpected error:', err);
            setLoadingState(DEFAULT_LOADING_STATE);
        });
    }, [processFilesAsync]);

    const handleClearData = () => {
        setDataSets([]);
        setActiveTab(0);
        setSortState(DEFAULT_SORT_STATE);
        setColumnFilters({});
        clearPersistedDataSets();
    };

    const startEditingHeader = (fileIndex: number, colIndex: number, currentValue: string) => {
        setEditingHeaderKey(`${fileIndex}-${colIndex}`);
        setEditHeaderValue(currentValue);
    };
    const saveHeaderName = (colIndex: number) => {
        const name = editHeaderValue.trim();
        setSettings(prev => {
            const columnCustomNames = { ...prev.columnCustomNames };
            if (name) columnCustomNames[colIndex] = name; else delete columnCustomNames[colIndex];
            return { ...prev, columnCustomNames };
        });
        setEditingHeaderKey(null);
    };
    const cancelEditingHeader = () => { setEditingHeaderKey(null); setEditHeaderValue(''); };

    const handleSort = useCallback((colIndex: number, direction: 'asc' | 'desc') => {
        setSortState(prev => prev.columnIndex === colIndex && prev.direction === direction
            ? DEFAULT_SORT_STATE
            : { columnIndex: colIndex, direction });
    }, []);

    const handleTypeChange = useCallback((colIndex: number, newType: ColumnType) => {
        setSettings(prev => ({ ...prev, columnTypeOverrides: { ...prev.columnTypeOverrides, [colIndex]: newType } }));
        setSortState(DEFAULT_SORT_STATE);
    }, []);

    const activeFileName = dataSets[activeTab]?.fileName ?? '';
    const pinnedColumns = useMemo(
        () => (settings.mergeFiles ? settings.pinnedColumns : settings.pinnedColumnsByFile[activeFileName] ?? []),
        [settings.mergeFiles, settings.pinnedColumns, settings.pinnedColumnsByFile, activeFileName],
    );
    const isPinned = useCallback((colIndex: number) => pinnedColumns.includes(colIndex), [pinnedColumns]);

    const handleTogglePin = useCallback((colIndex: number) => {
        const toggle = (cols: number[]) => (cols.includes(colIndex) ? cols.filter(c => c !== colIndex) : [...cols, colIndex].sort((a, b) => a - b));
        setSettings(prev => {
            if (prev.mergeFiles) return { ...prev, pinnedColumns: toggle(prev.pinnedColumns) };
            const { [activeFileName]: current = [], ...others } = prev.pinnedColumnsByFile;
            const next = toggle(current);
            return { ...prev, pinnedColumnsByFile: next.length > 0 ? { ...others, [activeFileName]: next } : others };
        });
    }, [activeFileName]);

    const handleFilterChange = useCallback((colIndex: number, value: string) => {
        setColumnFilters(prev => {
            const next = { ...prev };
            if (value.trim() === '') { delete next[colIndex]; } else { next[colIndex] = value; }
            return next;
        });
    }, []);

    const getFileHeadersAndRows = useCallback((fileRawRows: string[][]) => {
        if (fileRawRows.length === 0) return { headers: [] as string[], rows: [] as string[][] };
        const totalColumns = fileRawRows[0].length;
        const fileHeaders = settings.firstRowIsHeader ? fileRawRows[0] : [];
        const headers = Array.from({ length: totalColumns }, (_, i) =>
            settings.columnCustomNames[i] || (settings.firstRowIsHeader && fileHeaders[i] ? fileHeaders[i] : `Col ${i + 1}`)
        );
        const rows = settings.firstRowIsHeader ? fileRawRows.slice(1) : fileRawRows;
        return { headers, rows };
    }, [settings.firstRowIsHeader, settings.columnCustomNames]);

    const getColumnType = useCallback((colIndex: number, dataRows: string[][]): ColumnType => {
        return settings.columnTypeOverrides[colIndex] || detectColumnType(dataRows, colIndex);
    }, [settings.columnTypeOverrides]);

    const applySortToRows = useCallback((rows: string[][], dataRows: string[][]): string[][] => {
        if (sortState.columnIndex === null) return rows;
        const colType = getColumnType(sortState.columnIndex, dataRows);
        return [...rows].sort(getComparator(sortState.columnIndex, sortState.direction, colType));
    }, [sortState, getColumnType]);

    const activeData = dataSets[activeTab]?.data || [];

    const isolatedTable = useMemo(() => {
        const { headers, rows } = getFileHeadersAndRows(activeData);
        const dataRows = settings.firstRowIsHeader ? activeData.slice(1) : activeData;
        const getColType = (i: number) => getColumnType(i, dataRows);
        const filtered = applyFilters(rows, columnFilters, getColType);
        const sorted = applySortToRows(filtered, dataRows);
        return { headers, rows: sorted, totalBeforeFilter: rows.length };
    }, [activeData, getFileHeadersAndRows, applySortToRows, columnFilters, getColumnType, settings.firstRowIsHeader]);

    const activeColumnTypes = useMemo((): ColumnType[] => {
        const dataRows = settings.firstRowIsHeader ? activeData.slice(1) : activeData;
        if (dataRows.length === 0) return [];
        return Array.from({ length: dataRows[0]?.length || 0 }, (_, i) => getColumnType(i, dataRows));
    }, [activeData, settings.firstRowIsHeader, getColumnType]);

    const hasActiveFilters = Object.keys(columnFilters).length > 0;

    // Tab view uses an auto-width table, so a pinned column's sticky `left` is the measured
    // width of the pinned columns before it; re-measured whenever one of them resizes
    const tabHeaderRefs = useRef<(HTMLTableCellElement | null)[]>([]);
    const [tabPinOffsets, setTabPinOffsets] = useState<Record<number, number>>({});
    const tabPinnedColumns = useMemo(
        () => isolatedTable.headers.map((_, i) => i).filter(isPinned),
        [isolatedTable.headers, isPinned],
    );
    useLayoutEffect(() => {
        if (settings.mergeFiles) return;
        const measure = () => {
            const next: Record<number, number> = {};
            let left = 0;
            for (const i of tabPinnedColumns) { next[i] = left; left += tabHeaderRefs.current[i]?.offsetWidth ?? 0; }
            setTabPinOffsets(prev => JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
        };
        measure();
        const observer = new ResizeObserver(measure);
        tabPinnedColumns.forEach(i => { const el = tabHeaderRefs.current[i]; if (el) observer.observe(el); });
        return () => observer.disconnect();
    }, [tabPinnedColumns, settings.mergeFiles]);

    const mergePinOffset = useCallback((colIndex: number) =>
        MERGE_COLUMN_WIDTH * pinnedColumns.filter(c => c < colIndex).length,
    [pinnedColumns]);

    // -------------------------------------------------------------------------
    // EXPORT CSV — three modes:
    //   1. handleExportTabCSV       → Tab View only: export active tab with sort+filter applied.
    //   2. handleExportMergedCSV    → Merge View: export ONE combined CSV with filename separator rows.
    //   3. handleExportAllCSVFiles  → Merge View: export each dataset as a SEPARATE CSV download,
    //                                  each with current sort+filter applied.
    // -------------------------------------------------------------------------

    /**
     * Tab View export — exports only the currently visible tab.
     * Uses the memoized `isolatedTable` which already has sort + filter applied.
     */
    const handleExportTabCSV = useCallback(() => {
        if (dataSets.length === 0) return;
        const csvContent = buildCSVString(isolatedTable.headers, isolatedTable.rows);
        const originalName = dataSets[activeTab]?.fileName || 'exported_data.csv';
        const exportName = makeExportFileName(originalName);
        downloadFile(csvContent, exportName);
    }, [dataSets, isolatedTable, activeTab]);

    /**
     * Merge View — single combined CSV export.
     * Each dataset block is preceded by a single `FILE: <filename>` separator row,
     * followed by that file's column headers and visible (sorted + filtered) rows.
     * All rows are padded to the max column width across all blocks so the output
     * remains a rectangular CSV.
     */
    const handleExportMergedCSV = useCallback(() => {
        if (dataSets.length === 0) return;

        const blocks = dataSets.map(dataset => {
            const { headers, rows } = getFileHeadersAndRows(dataset.data);
            const dataRows = settings.firstRowIsHeader ? dataset.data.slice(1) : dataset.data;
            const getColType = (i: number) => getColumnType(i, dataRows);
            const filtered = applyFilters(rows, columnFilters, getColType);
            const sorted = applySortToRows(filtered, dataRows);
            return { fileName: dataset.fileName, headers, rows: sorted };
        });

        const maxCols = blocks.reduce((max, block) => Math.max(max, block.headers.length, maxRowLength(block.rows)), 1);

        const mergedRows: string[][] = [];
        for (const block of blocks) {
            mergedRows.push(padCSVRow([`FILE: ${block.fileName}`], maxCols));
            if (block.headers.length > 0) mergedRows.push(padCSVRow(block.headers, maxCols));
            for (const row of block.rows) mergedRows.push(padCSVRow(row, maxCols));
        }

        const csvContent = buildCSVStringFromRows(mergedRows);
        downloadFile(csvContent, 'merged_exported.csv');
    }, [
        dataSets,
        settings.firstRowIsHeader,
        getFileHeadersAndRows,
        getColumnType,
        columnFilters,
        applySortToRows,
    ]);

    /**
     * Merge View — exports each dataset as its own SEPARATE CSV file.
     * Triggers one browser download per dataset, each containing the current
     * sort + filter results for that file. Filenames use `<original>_exported.csv`.
     */
    const handleExportAllCSVFiles = useCallback(() => {
        if (dataSets.length === 0) return;

        dataSets.forEach((dataset, index) => {
            const { headers, rows } = getFileHeadersAndRows(dataset.data);
            const dataRows = settings.firstRowIsHeader ? dataset.data.slice(1) : dataset.data;
            const getColType = (i: number) => getColumnType(i, dataRows);
            const filtered = applyFilters(rows, columnFilters, getColType);
            const sorted = applySortToRows(filtered, dataRows);

            const csvContent = buildCSVString(headers, sorted);
            const exportName = makeExportFileName(dataset.fileName);
            // browsers drop downloads started in the same tick: space them out
            setTimeout(() => downloadFile(csvContent, exportName), index * 300);
        });
    }, [
        dataSets,
        settings.firstRowIsHeader,
        getFileHeadersAndRows,
        getColumnType,
        columnFilters,
        applySortToRows,
    ]);

    return (
        <>
            <LoadingOverlay state={loadingState} />
            <div className="h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100 transition-colors duration-300 font-sans flex flex-col overflow-hidden">
                <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 flex flex-col sm:flex-row justify-between items-center gap-4 z-40 shadow-xs shrink-0">
                    <div className="flex items-center gap-2">
                        <svg className="w-6 h-6 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                        <h1 className="text-xl font-bold tracking-tight">CSV Viewer</h1>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                        <label className="flex items-center gap-2 cursor-pointer bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition">
                            <input type="checkbox" checked={settings.stickyHeaders} onChange={e => updateSetting('stickyHeaders', e.target.checked)} className="rounded text-blue-600 focus:ring-blue-500 bg-slate-100 border-slate-300" />
                            <span className={`font-semibold ${settings.stickyHeaders ? 'text-green-600 dark:text-green-400' : 'text-slate-500'}`}>Sticky Headers</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition">
                            <input type="checkbox" checked={settings.mergeFiles} onChange={e => updateSettingWithSpinner('mergeFiles', e.target.checked)} className="rounded text-blue-600 focus:ring-blue-500 bg-slate-100 border-slate-300" />
                            <span className="font-semibold text-blue-600 dark:text-blue-400">Merge Files</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition">
                            <input type="checkbox" checked={settings.firstRowIsHeader} onChange={e => updateSettingWithSpinner('firstRowIsHeader', e.target.checked)} className="rounded text-blue-600 focus:ring-blue-500 bg-slate-100 border-slate-300" />
                            <span className="font-medium">1st Row = Header</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition">
                            <input type="checkbox" checked={settings.rememberData} onChange={e => handleToggleRememberData(e.target.checked)} className="rounded text-blue-600 focus:ring-blue-500 bg-slate-100 border-slate-300" />
                            <span className={`font-semibold ${settings.rememberData ? 'text-orange-600 dark:text-orange-400' : 'text-slate-500'}`}>Remember Data</span>
                        </label>
                        <ThemeButton mode={settings.theme} systemDark={systemDark} onCycle={() => updateSetting('theme', nextThemeMode(settings.theme))} />
                    </div>
                </header>

                <main className="flex-1 flex flex-col px-4 pt-4 gap-4 max-w-full overflow-hidden min-h-0 bg-slate-50 dark:bg-slate-900 transition-colors duration-300">
                    <input type="file" ref={fileInputRef} multiple accept=".csv" className="hidden" onChange={handleFileUpload} />

                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm shrink-0">
                        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                            {/* Import and Export as icons, the words in the tooltip (pattern export-import-icons) */}
                            <IconButton name="import-csv" onClick={handleTriggerFileInput} disabled={loadingState.active} title="Import: CSV files to view and clean (one or more)"><ImportIcon /></IconButton>
                            {dataSets.length > 0 && (
                                <>
                                    {settings.mergeFiles ? (
                                        <MenuButton
                                            name="export-csv"
                                            icon={<ExportIcon />}
                                            disabled={loadingState.active}
                                            title="Export: all visible data as CSV, one merged file or each file separately"
                                            items={[
                                                { key: 'merged', label: 'One merged CSV', hint: 'All visible data as ONE merged CSV file (filename separator rows between blocks)' },
                                                { key: 'each', label: 'Each file separately', hint: 'Current sort & filters applied (one download per file)' },
                                            ]}
                                            onPick={key => (key === 'merged' ? handleExportMergedCSV() : handleExportAllCSVFiles())}
                                        />
                                    ) : (
                                        <IconButton name="export-csv" onClick={handleExportTabCSV} disabled={loadingState.active} title="Export: current tab as CSV with sort & filters applied"><ExportIcon /></IconButton>
                                    )}
                                    <button
                                        onClick={handleClearData}
                                        disabled={loadingState.active}
                                        className="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2.5 rounded-lg font-semibold transition-colors"
                                    >
                                        Clear Data
                                    </button>
                                </>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-sm w-full md:w-auto">
                            <span className="text-slate-500 dark:text-slate-400 mr-2 font-medium">Config:</span>
                            <button onClick={handleResetSettings} className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 transition font-medium">Reset</button>
                            <IconButton name="export-settings" onClick={handleExportSettings} title="Export: settings as a JSON file"><ExportIcon /></IconButton>
                            <IconButton name="import-settings" onClick={() => settingsInputRef.current?.click()} title="Import: settings from a JSON file made by Export"><ImportIcon /></IconButton>
                            <input type="file" ref={settingsInputRef} accept=".json" className="hidden" onChange={handleImportSettings} />
                            {hasActiveFilters && <button onClick={() => setColumnFilters({})} className="px-3 py-1.5 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 rounded-md hover:bg-blue-100 dark:hover:bg-blue-900/50 transition font-medium text-xs">Clear All Filters</button>}
                        </div>
                    </div>

                    {dataSets.length === 0 && !loadingState.active ? (
                        <div onClick={handleTriggerFileInput} className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-900/50 cursor-pointer group hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/20 dark:hover:bg-blue-950/10 transition-all duration-200">
                            <svg className="w-16 h-16 mb-4 opacity-50 group-hover:opacity-80 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                            <p className="text-lg font-medium group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">No CSV files loaded</p>
                            <p className="text-sm opacity-80 group-hover:opacity-100 transition-opacity">Upload CSV files to view and clean the data.</p>
                        </div>
                    ) : dataSets.length > 0 ? (
                        <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
                            {!settings.mergeFiles && (
                                <div className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 px-2 py-2 gap-2 themed-scroll shrink-0">
                                    {dataSets.map((ds, idx) => (
                                        <button key={idx} onClick={() => setActiveTab(idx)} className={`px-4 py-2 rounded-md text-sm font-semibold whitespace-nowrap transition-colors ${activeTab === idx ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm border border-slate-200 dark:border-slate-700' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'}`}>{ds.fileName}</button>
                                    ))}
                                </div>
                            )}
                            {hasActiveFilters && !settings.mergeFiles && (
                                <div className="flex items-center gap-2 px-4 py-1.5 bg-blue-50 dark:bg-blue-950/30 border-b border-blue-200 dark:border-blue-800/50 text-xs text-blue-700 dark:text-blue-400 shrink-0">
                                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" /></svg>
                                    <span className="font-semibold">Showing {isolatedTable.rows.length} of {isolatedTable.totalBeforeFilter} rows</span>
                                    <span className="text-blue-500 dark:text-blue-500">({isolatedTable.totalBeforeFilter - isolatedTable.rows.length} filtered out)</span>
                                </div>
                            )}
                            <div className="flex-1 overflow-auto table-container relative min-h-0">
                                {settings.mergeFiles ? (
                                    <div className="space-y-12 bg-slate-50/30 dark:bg-slate-900/10 w-max min-w-full">
                                        {dataSets.map((dataset, fileIdx) => {
                                            const { headers, rows } = getFileHeadersAndRows(dataset.data);
                                            const dataRows = settings.firstRowIsHeader ? dataset.data.slice(1) : dataset.data;
                                            const getColType = (i: number) => getColumnType(i, dataRows);
                                            const filtered = applyFilters(rows, columnFilters, getColType);
                                            const sorted = applySortToRows(filtered, dataRows);
                                            return (
                                                <div key={fileIdx} className="relative border-b border-slate-200 dark:border-slate-800 last:border-none bg-white dark:bg-slate-950 flex flex-col w-full">
                                                    <div className={`${settings.stickyHeaders ? 'sticky top-0 z-30' : ''} bg-white dark:bg-slate-950 flex flex-col -mb-px`}>
                                                        <div className="bg-blue-50 dark:bg-blue-950 border-b border-blue-200 dark:border-blue-900/50 select-none py-1.5 h-8 w-max min-w-full flex items-center justify-between">
                                                            <span className="sticky left-0 px-4 text-xs font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 z-10 py-1">
                                                                FILE [{fileIdx + 1}/{dataSets.length}]: {dataset.fileName}
                                                                {hasActiveFilters && <span className="ml-2 text-blue-500">({sorted.length}/{rows.length} rows)</span>}
                                                            </span>
                                                            <span className="sticky right-0 px-4 text-[10px] uppercase tracking-wider font-semibold text-blue-700/50 dark:text-blue-400/50 bg-blue-50 dark:bg-blue-950 z-10 py-1">Merged Block</span>
                                                        </div>
                                                        <div className="flex bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-semibold pt-[9px]">
                                                            {headers.map((header, i) => (
                                                                <div key={i} style={isPinned(i) ? { left: mergePinOffset(i) } : undefined} className={`px-4 py-2 shrink-0 flex items-center justify-between gap-1 w-[180px] bg-slate-100 dark:bg-slate-800 ${isPinned(i) ? 'sticky z-35 border-r border-slate-300 dark:border-slate-700 font-bold' : ''}`}>
                                                                    <ColumnHeader header={header} colIndex={i} fileIndex={fileIdx} sortState={sortState} colType={getColType(i)} isEditing={editingHeaderKey === `${fileIdx}-${i}`} editValue={editHeaderValue} filterValue={columnFilters[i] || ''} onEditChange={setEditHeaderValue} onEditStart={() => startEditingHeader(fileIdx, i, header)} onEditSave={() => saveHeaderName(i)} onEditCancel={cancelEditingHeader} onSort={handleSort} onTypeChange={handleTypeChange} onFilterChange={handleFilterChange} isPinned={isPinned(i)} onTogglePin={handleTogglePin} isMergeView={true} />
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                    <div className="divide-y divide-slate-200 dark:divide-slate-800 flex flex-col text-sm">
                                                        {sorted.map((row, ri) => (
                                                            <div key={ri} className="flex hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">
                                                                {headers.map((_, ci) => (
                                                                    <div key={ci} style={isPinned(ci) ? { left: mergePinOffset(ci) } : undefined} className={`px-4 py-2 shrink-0 w-[180px] text-slate-800 dark:text-slate-300 truncate ${isPinned(ci) ? 'sticky bg-white dark:bg-slate-950 font-medium z-10 border-r border-slate-200 dark:border-slate-800 shadow-2xs' : ''}`}>{row[ci] || ''}</div>
                                                                ))}
                                                            </div>
                                                        ))}
                                                        {sorted.length === 0 && <div className="px-4 py-8 text-center text-slate-500 w-full">{hasActiveFilters ? 'No rows match the current filters.' : 'No data rows parsed.'}</div>}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <table className="w-full text-left border-collapse text-sm whitespace-nowrap">
                                        <thead>
                                        <tr className="text-slate-700 dark:text-slate-300">
                                            {isolatedTable.headers.map((header, i) => (
                                                <th key={i} ref={el => { tabHeaderRefs.current[i] = el; }} style={isPinned(i) ? { left: tabPinOffsets[i] ?? 0 } : undefined} className={`px-4 py-2 border-b border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 relative outline-1 outline-slate-100 dark:outline-slate-800 ${settings.stickyHeaders ? 'sticky top-0 z-20' : ''} ${isPinned(i) ? `sticky border-r border-slate-300 dark:border-slate-700 ${settings.stickyHeaders ? 'z-30' : 'z-10'}` : ''}`}>
                                                    <ColumnHeader header={header} colIndex={i} fileIndex={activeTab} sortState={sortState} colType={activeColumnTypes[i] || 'string'} isEditing={editingHeaderKey === `${activeTab}-${i}`} editValue={editHeaderValue} filterValue={columnFilters[i] || ''} onEditChange={setEditHeaderValue} onEditStart={() => startEditingHeader(activeTab, i, header)} onEditSave={() => saveHeaderName(i)} onEditCancel={cancelEditingHeader} onSort={handleSort} onTypeChange={handleTypeChange} onFilterChange={handleFilterChange} isPinned={isPinned(i)} onTogglePin={handleTogglePin} />
                                                </th>
                                            ))}
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                        {isolatedTable.rows.map((row, ri) => (
                                            <tr key={ri} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">
                                                {isolatedTable.headers.map((_, ci) => (
                                                    <td key={ci} style={isPinned(ci) ? { left: tabPinOffsets[ci] ?? 0 } : undefined} className={`px-4 py-2 text-slate-800 dark:text-slate-300 ${isPinned(ci) ? 'sticky bg-white dark:bg-slate-950 font-medium z-10 border-r border-slate-200 dark:border-slate-800' : ''}`}>{row[ci] || ''}</td>
                                                ))}
                                            </tr>
                                        ))}
                                        {isolatedTable.rows.length === 0 && (
                                            <tr><td colSpan={isolatedTable.headers.length || 1} className="px-4 py-8 text-center text-slate-500">{hasActiveFilters ? 'No rows match the current filters.' : 'No table data extracted.'}</td></tr>
                                        )}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950" />
                    )}
                </main>
                <footer className="flex h-4 shrink-0 items-center justify-center px-4 text-[10px] leading-none text-slate-400">
                    <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-slate-600 dark:hover:text-slate-200">
                        daggerok &copy; {new Date().getFullYear()}
                    </a>
                </footer>
            </div>
        </>
    );
};

// ============================================================================
// BOOTSTRAP
// ============================================================================

const rootElement = document.getElementById('root');
if (rootElement) {
    createRoot(rootElement).render(<React.StrictMode><App /></React.StrictMode>);
} else {
    console.error("Failed to find root element.");
}
