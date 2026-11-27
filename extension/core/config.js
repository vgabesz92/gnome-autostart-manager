// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

// Pure configuration model shared by the Shell, the preferences and node tests.
// No GObject introspection imports here, node must be able to load it.

const CONFIG_VERSION = 1;

export const MODES = Object.freeze(['window', 'minimized', 'background']);
export const QUEUE_MODES = Object.freeze(['sequential', 'parallel']);

export const MAX_ENTRY_DELAY = 600;
export const MAX_MINIMIZE_MS = 60000;

export const DEFAULT_ENTRY = Object.freeze({
    enabled: true,
    mode: 'window',
    args: '',
    delay: 0,
    skipQueue: false,
    closeWindow: false,
    minimizeMs: 4000,
});

function clampInt(value, min, max, fallback) {
    const n = Number.parseInt(value, 10);
    if (!Number.isFinite(n))
        return fallback;
    return Math.min(max, Math.max(min, n));
}

export function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id.endsWith('.desktop'))
        return null;

    return {
        id: raw.id,
        enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_ENTRY.enabled,
        mode: MODES.includes(raw.mode) ? raw.mode : DEFAULT_ENTRY.mode,
        args: typeof raw.args === 'string' ? raw.args : DEFAULT_ENTRY.args,
        delay: clampInt(raw.delay, 0, MAX_ENTRY_DELAY, DEFAULT_ENTRY.delay),
        skipQueue: typeof raw.skipQueue === 'boolean' ? raw.skipQueue : DEFAULT_ENTRY.skipQueue,
        closeWindow: typeof raw.closeWindow === 'boolean' ? raw.closeWindow : DEFAULT_ENTRY.closeWindow,
        minimizeMs: clampInt(raw.minimizeMs, 0, MAX_MINIMIZE_MS, DEFAULT_ENTRY.minimizeMs),
    };
}

export function parseConfig(text) {
    let data;
    try {
        data = JSON.parse(text);
    } catch (e) {
        if (!(e instanceof SyntaxError))
            throw e;
        return [];
    }

    const list = Array.isArray(data?.apps) ? data.apps : [];
    const seen = new Set();
    const apps = [];
    for (const raw of list) {
        const entry = normalizeEntry(raw);
        if (!entry || seen.has(entry.id))
            continue;
        seen.add(entry.id);
        apps.push(entry);
    }
    return apps;
}

export function serializeConfig(apps) {
    return JSON.stringify({version: CONFIG_VERSION, apps: apps.map(normalizeEntry).filter(Boolean)});
}

export function addEntries(apps, ids, makeEntry = id => ({...DEFAULT_ENTRY, id})) {
    const present = new Set(apps.map(a => a.id));
    const added = ids.filter(id => !present.has(id)).map(id => normalizeEntry(makeEntry(id))).filter(Boolean);
    return [...apps, ...added];
}

export function removeEntry(apps, id) {
    return apps.filter(a => a.id !== id);
}

export function updateEntry(apps, id, changes) {
    return apps.map(a => (a.id === id ? normalizeEntry({...a, ...changes, id}) : a));
}

// Moves `id` so it ends up directly before (or after) `targetId`.
export function moveEntry(apps, id, targetId, after = false) {
    if (id === targetId)
        return apps;
    const item = apps.find(a => a.id === id);
    if (!item || !apps.some(a => a.id === targetId))
        return apps;

    const rest = apps.filter(a => a.id !== id);
    const index = rest.findIndex(a => a.id === targetId) + (after ? 1 : 0);
    rest.splice(index, 0, item);
    return rest;
}

export function moveBy(apps, id, delta) {
    const from = apps.findIndex(a => a.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= apps.length)
        return apps;

    const result = [...apps];
    const [item] = result.splice(from, 1);
    result.splice(to, 0, item);
    return result;
}
