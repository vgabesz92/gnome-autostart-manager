// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

// gjs -m tests/gjs/runtime.js: GLib/Gio parts of the Shell code, without a Shell.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {sleep, waitAtMost, waitForNewWindow, isCancelled} from '../../extension/shell/waits.js';
import {SessionMarker} from '../../extension/shell/sessionMarker.js';
import {appInfoWithArgs} from '../../extension/shell/desktopEntry.js';

const loop = new GLib.MainLoop(null, false);
const results = [];
const check = (name, ok) => results.push([name, ok]);
const now = () => GLib.get_monotonic_time() / 1000;

class FakeApp {
    constructor() {
        this.windows = 0;
        this.handlers = new Map();
        this.nextId = 1;
    }

    connect(_signal, cb) {
        this.handlers.set(this.nextId, cb);
        return this.nextId++;
    }

    disconnect(id) {
        this.handlers.delete(id);
    }

    get_n_windows() {
        return this.windows;
    }

    addWindow() {
        this.windows++;
        [...this.handlers.values()].forEach(cb => cb());
    }
}

async function main() {
    let t = now();
    await sleep(0.2, new Gio.Cancellable());
    check('sleep waits', now() - t >= 190);

    const skip = new Gio.Cancellable();
    t = now();
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
        skip.cancel();
        return GLib.SOURCE_REMOVE;
    });
    await sleep(5, new Gio.Cancellable(), skip);
    check('skip resolves early', now() - t < 1000);

    const cancel = new Gio.Cancellable();
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
        cancel.cancel();
        return GLib.SOURCE_REMOVE;
    });
    try {
        await sleep(5, cancel);
        check('cancel rejects', false);
    } catch (e) {
        check('cancel rejects', isCancelled(e));
    }

    const app = new FakeApp();
    t = now();
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 80, () => {
        app.addWindow();
        return GLib.SOURCE_REMOVE;
    });
    await waitForNewWindow(app, 0, 5, new Gio.Cancellable());
    check('window wait resolves on new window', now() - t < 1000 && app.handlers.size === 0);

    t = now();
    await waitForNewWindow(app, 1, 1, new Gio.Cancellable());
    check('window wait times out', now() - t >= 900 && app.handlers.size === 0);

    const later = (ms, value) => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve(value);
        return GLib.SOURCE_REMOVE;
    }));
    check('waitAtMost passes the value through', await waitAtMost(later(50, true), 5) === true);
    t = now();
    check('waitAtMost gives up after the timeout', await waitAtMost(later(3000, true), 1) === undefined &&
        now() - t < 2000);

    const dir = GLib.dir_make_tmp('aum-XXXXXX');
    const path = GLib.build_filenamev([dir, 'org.example.Chat.desktop']);
    GLib.file_set_contents(path, [
        '[Desktop Entry]', 'Type=Application', 'Name=Chat', 'DBusActivatable=true',
        'Exec=/usr/bin/env --chdir=/ chat @@u %U @@', '',
    ].join('\n'));
    const info = appInfoWithArgs(path, '--start-in-tray --title "My Chat"');
    check('Exec gets the extra arguments',
        info.get_commandline() === '/usr/bin/env --chdir=/ chat --start-in-tray --title "My Chat"');
    check('DBusActivatable is dropped', !info.has_key('DBusActivatable'));

    const marker = new SessionMarker('autostart-manager-test@gavnir');
    const first = await marker.claim(new Gio.Cancellable());
    const second = await marker.claim(new Gio.Cancellable());
    check('marker claims once per process', first && !second);
}

main().catch(e => {
    logError(e);
    check('no exception', false);
}).finally(() => loop.quit());
loop.run();

let failed = 0;
for (const [name, ok] of results) {
    print(`${ok ? 'ok' : 'FAIL'} - ${name}`);
    if (!ok)
        failed++;
}
System.exit(failed ? 1 : 0);
