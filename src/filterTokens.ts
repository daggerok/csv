/// <reference lib="esnext" />
// Filter text of one column: split into tokens and read the numeric ones. Plain functions (tests: filterTokens.test.ts)
import { parseAmount } from './columnTypes';

export interface NumericFilterCondition { type: 'numeric'; value: number; operator: '=' | '!=' | '>' | '>=' | '<' | '<='; }

/** 1,500 and 1,234.5 (thousands), 1,5 and 1.234,5 (decimal comma); 1,5,10 is not one number. */
const ONE_NUMBER = /^(\d{1,3}(,\d{3})+(\.\d+)?|\d+,\d+|\d{1,3}(\.\d{3})+,\d+|[^,]*)$/;

/**
 * In numeric mode a comma between two digits belongs to the number (>1,5 and >1,000); a comma with a space, before
 * an operator or in a list that is not one number (1,5,10) is OR; write "10, 100" (with a space) for 10 OR 100.
 */
export function tokenizeFilterInput(input: string, numeric: boolean = false): string[] {
    const tokens: string[] = [];
    let i = 0;
    const len = input.length;
    const ends = () => input[i] === ' ' || input[i] === '\t'
        || (input[i] === ',' && !(numeric && /\d,\d/.test(input.slice(i - 1, i + 2))));
    const push = (token: string) => {
        if (ONE_NUMBER.test(token.replace(/^[^\d.,]+|%$/g, ''))) tokens.push(token);
        else token.split(',').forEach((part, n) => tokens.push(...(n ? [',', part] : [part])));
    };
    while (i < len) {
        if (input[i] === ' ' || input[i] === '\t') { i++; continue; }
        if (input[i] === ',') { tokens.push(','); i++; continue; }
        let token = '';
        if (input[i] === '!' && i + 1 < len) {
            if (input[i + 1] === '"' || input[i + 1] === "'") { token = '!'; i++; }
            else { token = '!'; i++; while (i < len && !ends()) { token += input[i]; i++; } push(token); continue; }
        }
        if (input[i] === '"' || input[i] === "'") {
            const quote = input[i]; i++;
            while (i < len && input[i] !== quote) { token += input[i]; i++; }
            if (i < len) i++;
            tokens.push(token); continue;
        }
        while (i < len && !ends()) { token += input[i]; i++; }
        if (token) push(token);
    }
    return tokens;
}

const NUMERIC_TOKEN_REGEX = /^(!?)(>=|<=|!=|>|<|=)?\$?(-?[\d,.]+)%?$/;

export function parseNumericToken(token: string): NumericFilterCondition | null {
    const match = token.match(NUMERIC_TOKEN_REGEX);
    if (!match) return null;
    const [, negPrefix, operatorStr, numStr] = match;
    // Read like a cell of the column (`parseAmount`), so 1,5 is one and a half
    const value = parseAmount(numStr.replace(/^-/, ''))?.value ?? NaN;
    if (isNaN(value)) return null;
    const signed = numStr.startsWith('-') ? -value : value;
    let operator: NumericFilterCondition['operator'];
    if (operatorStr) {
        if (negPrefix === '!') {
            const inv: Record<string, NumericFilterCondition['operator']> = { '>': '<=', '>=': '<', '<': '>=', '<=': '>', '=': '!=', '!=': '=' };
            operator = inv[operatorStr] || '=';
        } else { operator = operatorStr as NumericFilterCondition['operator']; }
    } else { operator = negPrefix === '!' ? '!=' : '='; }
    return { type: 'numeric', value: signed, operator };
}
