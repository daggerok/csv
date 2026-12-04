/// <reference lib="esnext" />
// MenuButton.tsx
/**
 * An icon button that opens a short list of actions under itself (pattern export-import-icons: a button with several
 * ways opens a menu under the icon, the menu items keep their words). Same behaviour as accounts
 * `src/viewer/ui/MenuButton.tsx`: a click on an item, a click elsewhere or Esc closes it; ArrowDown and ArrowUp walk the
 * items; the list hangs from the button's left edge, or from its right edge when that would leave the window.
 * `title` is the tooltip and the same text is the `aria-label`.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { ICON_BUTTON } from './icons';

export interface MenuItem { key: string; label: string; hint?: string }

export function MenuButton({ icon, title, items, onPick, name, disabled }: { icon: ReactNode; title: string; items: MenuItem[]; onPick: (key: string) => void; name: string; disabled?: boolean }) {
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    const [right, setRight] = useState(false);
    useLayoutEffect(() => {
        if (!open) { setRight(false); return; }
        const r = menu.current?.getBoundingClientRect();
        if (r && r.right > (window.innerWidth || document.documentElement.clientWidth) - 8) setRight(true);
    }, [open]);
    useEffect(() => {
        if (!open) return;
        const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', away);
        return () => document.removeEventListener('mousedown', away);
    }, [open]);
    // a disabled button (a file is loading) never keeps its menu open
    useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
    const onKey = (e: KeyboardEvent) => {
        if (!open) return;
        if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); box.current?.querySelector<HTMLButtonElement>('[aria-haspopup]')?.focus(); return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const list = Array.from(box.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
        const at = list.indexOf(document.activeElement as HTMLButtonElement);
        const down = e.key === 'ArrowDown';
        list[at < 0 ? (down ? 0 : list.length - 1) : (at + (down ? 1 : list.length - 1)) % list.length]?.focus();
    };
    return (
        <div ref={box} className="relative" onKeyDown={onKey} data-menu={name}>
            <button type="button" className={`${ICON_BUTTON}${open ? ' !text-blue-600 dark:!text-blue-400' : ''}`} aria-haspopup="menu" aria-expanded={open}
                    title={title} aria-label={title} disabled={disabled} onClick={() => setOpen(v => !v)}>
                {icon}
            </button>
            {open && (
                <div ref={menu} role="menu" className={`absolute ${right ? 'right-0' : 'left-0'} top-full z-50 mt-1 min-w-64 rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800`} data-align={right ? 'right' : 'left'}>
                    {items.map(it => (
                        <button key={it.key} type="button" role="menuitem" data-menu-item={it.key} onClick={() => { setOpen(false); onPick(it.key); }}
                                className="block w-full cursor-pointer rounded-md px-3 py-2 text-left text-sm hover:bg-slate-100 focus:bg-slate-100 focus:outline-none dark:hover:bg-slate-700 dark:focus:bg-slate-700">
                            <div className="font-medium text-slate-800 dark:text-slate-100">{it.label}</div>
                            {it.hint && <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{it.hint}</div>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
