import React from 'react';

/** Says how many rows of the file are not in the table; draws nothing when there are none or the number is unknown. */
export const SkippedRowsNote: React.FC<{ count: number | undefined; className?: string }> = ({ count, className = '' }) => {
    if (typeof count !== 'number' || !(count > 0)) return null;
    return (
        <span
            title="Text above or below the table, or another section of the file. Only the longest table is shown and exported; empty lines are not counted"
            className={`text-amber-700 dark:text-amber-400 ${className}`}
        >
            {count} {count === 1 ? 'row' : 'rows'} of the file not in the table
        </span>
    );
};
