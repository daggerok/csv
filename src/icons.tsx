/// <reference lib="esnext" />
// icons.tsx
/**
 * Shared icon set of the CSV Viewer (pattern export-import-icons, owner 2026-12-04: "is this looks like upload or
 * download? can we use some icon / emoji for that instead of text button? text can be tooltipped").
 *
 * - `ExportIcon`: an arrow down into a tray (export, save, download)
 * - `ImportIcon`: the same tray with the arrow up (import, load, upload)
 * - `ICON_BUTTON`: the look of a standalone icon button: no background, grey, darker on hover, the brand blue for the
 *   keyboard focus only (no focus ring after a click), disabled at 40 % opacity, never hidden; an invisible 44 px hit
 *   area on touch screens (index.css `.hit`)
 * - `IconButton`: a button holding only an icon; `title` is its tooltip and the same text is its `aria-label`, in the
 *   shape `<Verb>: <what it does>`
 *
 * The drawings are the canonical ones of accounts `src/viewer/ui/icons.tsx` (24 x 24, stroke 2, round caps and joins,
 * `currentColor`), drawn 18 px.
 */
import type { ReactNode } from 'react';

const svg = (children: ReactNode) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]" aria-hidden>{children}</svg>
);

/** Export: an arrow down into a tray, the common sign of a download */
export const ExportIcon = () => svg(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></>);
/** Import: the same tray, arrow up */
export const ImportIcon = () => svg(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" /></>);

export const ICON_BUTTON = 'hit [--hit-y:9px] grid flex-none cursor-pointer place-items-center rounded-md p-1 text-slate-500 outline-none transition-colors hover:text-slate-900 focus-visible:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-slate-500 dark:text-slate-400 dark:hover:text-white dark:focus-visible:text-blue-400 dark:disabled:hover:text-slate-400';

/** a button that shows only an icon; the words live in `title` (tooltip) and `aria-label` */
export function IconButton({ title, onClick, disabled, children, name }: { title: string; onClick: () => void; disabled?: boolean; children: ReactNode; name?: string }) {
    return (
        <button type="button" className={ICON_BUTTON} title={title} aria-label={title} onClick={onClick} disabled={disabled} data-icon-button={name}>
            {children}
        </button>
    );
}
