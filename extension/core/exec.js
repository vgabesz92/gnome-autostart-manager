// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

// Desktop Entry "Exec" handling: strip field codes, append extra arguments.
// See the Desktop Entry Specification, "The Exec key".

const FIELD_CODE = /%[fFuUdDnNickvm]/g;
const FLATPAK_MARKER = /^@@[uf]?$/;
const NEEDS_QUOTING = /[\s"'\\><~|&;$*?#()`]/;

// Splits an Exec value into raw tokens, keeping double-quoted parts intact.
function tokenizeExec(exec) {
    const tokens = [];
    let current = '';
    let quoted = false;
    let escaped = false;

    for (const ch of exec) {
        if (escaped) {
            current += ch;
            escaped = false;
        } else if (quoted && ch === '\\') {
            current += ch;
            escaped = true;
        } else if (ch === '"') {
            current += ch;
            quoted = !quoted;
        } else if (!quoted && /\s/.test(ch)) {
            if (current)
                tokens.push(current);
            current = '';
        } else {
            current += ch;
        }
    }
    if (current)
        tokens.push(current);
    return tokens;
}

export function stripFieldCodes(exec) {
    return tokenizeExec(exec)
        .filter(t => !FLATPAK_MARKER.test(t))
        .map(t => t.replace(/%%/g, '\0').replace(FIELD_CODE, '').replace(/\0/g, '%%'))
        .filter(t => t !== '' && t !== '""')
        .join(' ');
}

// Splits user supplied arguments the way a shell would (quotes, backslashes).
export function splitArgs(text) {
    const args = [];
    let current = '';
    let has = false;
    let quote = null;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quote === "'") {
            if (ch === "'")
                quote = null;
            else
                current += ch;
        } else if (quote === '"') {
            if (ch === '"')
                quote = null;
            else if (ch === '\\' && i + 1 < text.length)
                current += text[++i];
            else
                current += ch;
        } else if (ch === "'" || ch === '"') {
            quote = ch;
            has = true;
        } else if (ch === '\\' && i + 1 < text.length) {
            current += text[++i];
            has = true;
        } else if (/\s/.test(ch)) {
            if (has)
                args.push(current);
            current = '';
            has = false;
        } else {
            current += ch;
            has = true;
        }
    }
    if (quote)
        throw new SyntaxError(`unterminated ${quote} quote`);
    if (has)
        args.push(current);
    return args;
}

export function quoteExecArg(arg) {
    const escaped = arg.replace(/%/g, '%%');
    if (escaped !== '' && !NEEDS_QUOTING.test(escaped))
        return escaped;
    return `"${escaped.replace(/(["`$\\])/g, '\\$1')}"`;
}

export function buildExec(exec, argsText) {
    const base = stripFieldCodes(exec);
    const extra = splitArgs(argsText).map(quoteExecArg);
    return [base, ...extra].filter(Boolean).join(' ');
}

export function isValidArgs(text) {
    try {
        splitArgs(text);
        return true;
    } catch (e) {
        if (e instanceof SyntaxError)
            return false;
        throw e;
    }
}
