/// <reference lib="esnext" />
// The theme button: light -> dark -> system (Auto); the icon is the theme in use, Auto carries an "A"; the title says what a click does
import React from 'react';
import { themeIcon, themeTitle, type ThemeMode } from './theme';

export const ThemeButton: React.FC<{ mode: ThemeMode; systemDark: boolean; onCycle: () => void }> = ({ mode, systemDark, onCycle }) => {
    const icon = themeIcon(mode, systemDark);
    const text = themeTitle(mode, systemDark);
    return (
        <button type="button" onClick={onCycle} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition" title={text} aria-label={text} data-theme-button={mode}>
            <span aria-hidden="true" className="relative inline-flex">
                {icon.icon}
                {icon.auto && <span data-auto className="absolute -right-1 -top-1 text-[8px] font-bold leading-none">A</span>}
            </span>
        </button>
    );
};
