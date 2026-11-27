// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import {shouldReminimize} from '../core/plan.js';

const nowMs = () => GLib.get_monotonic_time() / 1000;

// For a limited time after launch, minimizes or closes the windows an app maps.
// A window the app itself restores within the entry's minimizeMs is minimized again.
// With the 'close' action windows are only minimized until closeWindows() reports
// a tray icon: without one, closing could leave the app unreachable.
export class WindowWatcher {
    constructor() {
        this._watches = new Map();
    }

    watch(app, action, seconds, minimizeMs) {
        this.unwatch(app);

        const watch = {
            action,
            minimizeMs,
            seen: new Set(app.get_windows()),
            minimized: new Map(),
            canClose: false,
            windowsId: 0,
            timeoutId: 0,
        };
        watch.windowsId = app.connect('windows-changed', () => this._onWindowsChanged(watch, app));
        // Long enough to cover the re-minimize time of a window that maps late.
        const lifetimeMs = seconds * 1000 + minimizeMs;
        watch.timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, lifetimeMs, () => {
            watch.timeoutId = 0;
            this.unwatch(app);
            return GLib.SOURCE_REMOVE;
        });
        this._watches.set(app, watch);
    }

    unwatch(app) {
        const watch = this._watches.get(app);
        if (!watch)
            return;

        app.disconnect(watch.windowsId);
        if (watch.timeoutId)
            GLib.Source.remove(watch.timeoutId);
        for (const win of watch.minimized.keys())
            win.disconnectObject(this);
        this._watches.delete(app);
    }

    _onWindowsChanged(watch, app) {
        for (const win of app.get_windows()) {
            if (watch.seen.has(win))
                continue;
            watch.seen.add(win);

            if (win.get_window_type() !== Meta.WindowType.NORMAL || win.skip_taskbar)
                continue;

            if (watch.canClose && win.can_close())
                win.delete(global.get_current_time());
            else if (win.can_minimize())
                this._minimize(watch, win);
        }
    }

    // The app has a tray icon now: close the windows still minimized, and the
    // ones it maps from here on.
    closeWindows(app) {
        const watch = this._watches.get(app);
        if (!watch || watch.action !== 'close')
            return;

        watch.canClose = true;
        for (const win of [...watch.minimized.keys()]) {
            win.disconnectObject(this);
            watch.minimized.delete(win);
            if (win.minimized && win.can_close())
                win.delete(global.get_current_time());
        }
    }

    _minimize(watch, win) {
        watch.minimized.set(win, {first: nowMs(), count: 0});
        win.connectObject(
            'notify::minimized', () => this._onMinimizedChanged(watch, win),
            'unmanaged', () => {
                win.disconnectObject(this);
                watch.minimized.delete(win);
            }, this);
        win.minimize();
    }

    _onMinimizedChanged(watch, win) {
        const state = watch.minimized.get(win);
        if (win.minimized || !shouldReminimize(nowMs() - state.first, state.count, watch.minimizeMs))
            return;
        state.count++;
        win.minimize();
    }

    destroy() {
        for (const app of [...this._watches.keys()])
            this.unwatch(app);
    }
}
