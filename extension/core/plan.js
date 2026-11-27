// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

// Splits the enabled entries into what starts right away and what goes through the queue.

export function buildPlan(apps, {queueMode}) {
    const enabled = apps.filter(a => a.enabled);
    if (queueMode === 'parallel')
        return {immediate: enabled, queue: []};

    return {
        immediate: enabled.filter(a => a.skipQueue),
        queue: enabled.filter(a => !a.skipQueue),
    };
}

// What the queue waits for before the next launch: background apps usually
// never map a window, so for them it waits for a tray icon instead.
export function waitKind(entry, waitForPrevious) {
    if (!waitForPrevious)
        return null;
    return entry.mode === 'background' ? 'tray' : 'window';
}

// A window that comes back within `minimizeMs` of being minimized first was
// restored by the app itself (common with Electron), not by the user. The
// count cap stops a fight with an app that keeps restoring itself.
const REMINIMIZE_MAX = 20;

export function shouldReminimize(msSinceFirstMinimize, count, minimizeMs) {
    return msSinceFirstMinimize <= minimizeMs && count < REMINIMIZE_MAX;
}

// What happens to windows the app maps while it is being watched after launch.
export function windowAction(entry) {
    if (entry.mode === 'minimized')
        return 'minimize';
    if (entry.mode === 'background')
        return entry.closeWindow ? 'close' : 'minimize';
    return null;
}

// Lower bound of the time until the last app is launched (waiting for windows not counted).
export function estimateSeconds(apps, {queueMode, initialDelay, interval}) {
    const {immediate, queue} = buildPlan(apps, {queueMode});
    const immediateEnd = immediate.reduce((max, a) => Math.max(max, a.delay), 0);
    const queueEnd = queue.reduce((sum, a, i) => sum + a.delay + (i > 0 ? interval : 0), 0);
    if (!immediate.length && !queue.length)
        return 0;
    return initialDelay + Math.max(immediateEnd, queueEnd);
}
