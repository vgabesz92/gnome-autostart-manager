// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

function cancelledError() {
    return new GLib.Error(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED, 'Operation was cancelled');
}

export function isCancelled(e) {
    return e instanceof GLib.Error && e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED);
}

// Gio.Cancellable.connect() is g_cancellable_connect(): the callback runs when
// cancelled, and g_cancellable_disconnect() must not be called from inside it
// (it would deadlock). `origin` tells which handler is currently running.
function disconnectExcept(handlers, origin) {
    for (const [cancellable, id] of handlers) {
        if (cancellable !== origin)
            cancellable.disconnect(id);
    }
}

// Resolves after `seconds`. Cancelling `cancellable` rejects with CANCELLED,
// cancelling the optional `skip` resolves early.
export function sleep(seconds, cancellable, skip = null) {
    return new Promise((resolve, reject) => {
        if (cancellable.is_cancelled()) {
            reject(cancelledError());
            return;
        }
        if (seconds <= 0 || (skip && skip.is_cancelled())) {
            resolve();
            return;
        }

        const handlers = [];
        const sourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.round(seconds * 1000), () => {
            disconnectExcept(handlers, null);
            resolve();
            return GLib.SOURCE_REMOVE;
        });
        handlers.push([cancellable, cancellable.connect(() => {
            GLib.Source.remove(sourceId);
            disconnectExcept(handlers, cancellable);
            reject(cancelledError());
        })]);
        if (skip) {
            handlers.push([skip, skip.connect(() => {
                GLib.Source.remove(sourceId);
                disconnectExcept(handlers, skip);
                resolve();
            })]);
        }
    });
}

// Settles like `promise`, but resolves with undefined if it takes longer than `seconds`.
export function waitAtMost(promise, seconds) {
    return new Promise((resolve, reject) => {
        let sourceId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            sourceId = 0;
            resolve();
            return GLib.SOURCE_REMOVE;
        });
        const clear = () => {
            if (sourceId)
                GLib.Source.remove(sourceId);
            sourceId = 0;
        };
        promise.then(value => {
            clear();
            resolve(value);
        }, e => {
            clear();
            reject(e);
        });
    });
}

// Resolves once `app` has more windows than `before`, or after `seconds`.
export function waitForNewWindow(app, before, seconds, cancellable) {
    return new Promise((resolve, reject) => {
        if (cancellable.is_cancelled()) {
            reject(cancelledError());
            return;
        }

        let sourceId = 0;
        let cancelId = 0;
        const windowsId = app.connect('windows-changed', () => {
            if (app.get_n_windows() <= before)
                return;
            app.disconnect(windowsId);
            GLib.Source.remove(sourceId);
            cancellable.disconnect(cancelId);
            resolve();
        });
        sourceId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            app.disconnect(windowsId);
            cancellable.disconnect(cancelId);
            resolve();
            return GLib.SOURCE_REMOVE;
        });
        cancelId = cancellable.connect(() => {
            app.disconnect(windowsId);
            GLib.Source.remove(sourceId);
            reject(cancelledError());
        });
    });
}
