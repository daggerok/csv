# CSV Viewer [![CI](https://github.com/daggerok/csv/actions/workflows/ci.yaml/badge.svg)](https://github.com/daggerok/csv/actions/workflows/ci.yaml)
A single-file client-side React application that parses, auto-cleans and displays data tables from raw Fidelity CSV
exports. Built with **Bun**, **Parcel**, **TypeScript** and **TailwindCSS v4**

---

## 🚀 Features & Architecture

### 1. Heuristic CSV Parsing Algorithm
Brokerage firms and financial reports typically contain messy headers, account preambles, and legal footers that
break standard SQL or naive CSV parsers. This application uses a custom heuristic processor:
* **Encoding and Delimiter:** UTF-8, UTF-16 with a byte order mark, else Windows-1252; comma or semicolon, by which
  one makes a table. A decimal comma (`1,50`, `1.234,56`) sorts as a decimal
* **Token Isolation:** Parses fields respecting double quotes, escaped quotes (`""`) and newlines inside quotes
* **Density Metrics:** Picks the most common column count across all rows (the larger one on a tie)
* **Contiguous Block Extraction:** A block starts at a row of that width (Fidelity data rows carry one extra trailing
  comma) and ends at a row of one cell, such as a title or a quoted disclaimer. The longest block is the table. Rows
  with missing or extra cells stay in it, padded with empty cells
* **Header Row:** Found for each file by itself: names above values, or text that does not come again below. The
  "1st Row = Header" checkbox shows the answer for the open file (all files in merge view) and corrects it
* **Nothing Dropped Silently:** When rows of the file are not in the table, their number is shown above it

### 2. Tailored UI/UX Enhancements
* **Natural Sort Order:** Loaded files and tabs are sorted via `Intl.Collator` with numeric ordering (`file2.csv`
  comes before `file10.csv`)
* **Import:** Click the empty-state placeholder or the Import icon (a tray with the arrow up) to open the file picker;
  Export is the same tray with the arrow down, hover an icon to see what it does
* **Column Types:** Each column is detected as text, number, percent, currency, market cap or date; the badge in the
  header shows the type and cycles it on click. Sorting and numeric filters follow the type
* **Numeric Filters:** `>10 <50` (both), `10, 100` (either, with a space after the comma). A comma inside a number
  belongs to it: `>1,5` is more than one and a half, `>1,000` more than a thousand
* **Dates:** `12/30/2025`, `2025-12-30`, `Dec-30-2025` and `30 Dec 2025` sort by time. A column is read day first when
  one of its rows cannot be month first (`30/12/2025`); filters treat a date as text
* **Sticky Layout:** Sticky table headers, plus pinned columns: the anchor button in a column header keeps that column
  at the left edge on horizontal scroll. Pins are per file in tabs and shared in merge view
* **Merge View and Export:** Show all files as stacked blocks, export the active tab, one merged CSV or every file
  separately, with sort and filters applied (in merge view the Export icon opens a menu with the two ways).
  Names like `Col 1`, shown for columns without a name, are not exported

### 3. State Persistence & StrictMode Safety
* Features **Synchronous Lazy State Initialization** from `localStorage` to avoid multi-effect race conditions and
  theme flickering often triggered by double-rendering in `React.StrictMode` environments during development
* Dark mode via the TailwindCSS v4 `dark` class kept in sync on the document root
* **Export/Import app configuration** as a JSON file
* Remembered files are in IndexedDB (database `csvViewer`), not in `localStorage`: its few MB are shared by every app
  on the same domain. Data kept there by older versions is moved on the first start

---

## 🛠️ Tech Stack

* **Runtime:** [Bun](https://bun.sh/)
* **Build Tool:** [Parcel](https://parceljs.org/)
* **Frontend Library:** React (TypeScript)
* **Styling Framework:** TailwindCSS v4, icons are inline SVGs

---

## 📦 Getting Started

### Prerequisites
Ensure you have [Bun](https://bun.sh/) installed locally on your development machine.

### Installation & Local Run

1. Clone the repository and navigate to the root directory:
   ```bash
   git clone https://github.com/daggerok/csv.git && cd $_
   ```

2. Install the necessary development dependencies:
   ```bash
   bun install -E
   ```

3. Launch the local Parcel development server with Hot Module Replacement (HMR):
   ```bash
   bun run serve
   ```

   `bun run dev` does the same, `bun test` runs the tests

4. Upgrade all ecosystem packages to their latest absolute versions:
   ```bash
   bunx npm-check-updates -u
   ```

## 📖 Production Deployment & Standalone Build

Since the entire system compiles into a self-contained Single Page Application (SPA) without requiring any heavy node
backend or cloud infrastructure, you can generate a static deployment bundle:

```bash
bun run build && bunx serve ./dist
```

The resulting optimized assets will be located inside the `./dist` folder, ready to be served from any static hosting
architecture or local offline workspace.

## 🛡️ Data Privacy Notice

This application executes entirely client-side inside your web browser. No financial data, statements, ledger indices,
or CSV filenames are transmitted to external cloud systems, tracking networks, or third-party servers. With
**Remember Data** on (the default), imported files are kept in this browser's IndexedDB until you turn it off or
click Clear Data

## ⚠️ Known Issues

Open problems, planned to be fixed later

### Large files block the browser
Files are read whole, parsed on the main thread, kept in React state and rendered without virtualization in both
tab and merge views. Big exports or many files at once freeze the tab. Fix: parse in a Web Worker and virtualize rows

### Parser trims quoted values
`parseCSVText` calls `field.trim()` on every field, quoted ones included, so `"  keep spaces  "` loses its spaces.
Fix: trim only unquoted fields and add parser fixtures (embedded quotes, whitespace, multiline values, extra and
missing columns, Fidelity preambles and footers)

### Financial data is remembered by default
`rememberData` defaults to `true`, so imported datasets stay in the browser on shared or managed machines. Fix:
default to `false`, word the toggle as "Store imported data in this browser"

### Column settings are shared by index across files
Custom names, type overrides, filters and sort are keyed by column index only, so renaming or filtering column 0 in
one file applies to column 0 of every file. Fix: key them by file (or schema) plus column index, as pinned columns
already are

### Vulnerable dependencies
On 2026-12-24 `bun audit` reports 4 vulnerabilities (2 high, 2 moderate), in build tooling: both high ones are
`browserslist` through Parcel. `bun audit --prod` reports none. Fix: wait for Parcel to move to a fixed version

### Few tests
`bun test` covers the theme, the table extraction, column types and sorting, the header row and the remembered data,
the delimiter and the file encoding, and runs in CI. Fix: unit tests for the filter grammar and the export files

### Accessibility and error reporting
The empty-state upload area is a clickable `<div>` (not reachable by keyboard), per-file import errors only go to
`console.error`, and invalid JSON or data the browser refuses to keep is reported with `alert()`. Fix: a real `<button>` or labeled
control, inline non-blocking notifications with per-file import warnings
