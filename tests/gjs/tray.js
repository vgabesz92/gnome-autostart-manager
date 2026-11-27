// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

// dbus-run-session -- gjs -m tests/gjs/tray.js: tray waiting against a fake StatusNotifierWatcher.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {listTrayItems, waitForTrayItem} from '../../extension/shell/trayWatcher.js';

const XML = `<node><interface name="org.kde.StatusNotifierWatcher">
  <property name="RegisteredStatusNotifierItems" type="as" access="read"/>
</interface></node>`;

const loop = new GLib.MainLoop(null, false);
const results = [];
const check = (name, ok) => results.push([name, ok]);
const now = () => GLib.get_monotonic_time() / 1000;

function ownName(name) {
    return new Promise((resolve, reject) => {
        Gio.bus_own_name_on_connection(Gio.DBus.session, name, Gio.BusNameOwnerFlags.NONE,
            () => resolve(), () => reject(new Error(`cannot own ${name}`)));
    });
}

async function main() {
    const cancellable = new Gio.Cancellable();
    check('no watcher -> null', await listTrayItems(cancellable) === null);

    const watcher = {RegisteredStatusNotifierItems: []};
    const exported = Gio.DBusExportedObject.wrapJSObject(XML, watcher);
    exported.export(Gio.DBus.session, '/StatusNotifierWatcher');
    await ownName('org.kde.StatusNotifierWatcher');

    const before = await listTrayItems(cancellable);
    check('watcher lists items', Array.isArray(before) && before.length === 0);

    // The owner's cgroup comes from a stub: the real one depends on the unit
    // the test runs in (a terminal's app scope, a vte-spawn scope, ...).
    const unitOf = unit => async () => `0::/user.slice/user-1000.slice/user@1000.service/app.slice/${unit}\n`;
    const noUnit = unitOf('');
    const wait = options => waitForTrayItem({appId: 'steam.desktop', before, cancellable, ...options});

    let t = now();
    check('no new item -> null after timeout',
        await wait({seconds: 2, cgroupOf: noUnit}) === null && now() - t >= 1900);

    const item = `${Gio.DBus.session.get_unique_name()}/StatusNotifierItem`;
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1200, () => {
        watcher.RegisteredStatusNotifierItems = [item];
        return GLib.SOURCE_REMOVE;
    });
    t = now();
    check('new item outside any app unit -> unknown when accepted',
        await wait({seconds: 10, accept: ['match', 'unknown'], cgroupOf: noUnit}) === 'unknown' && now() - t < 4000);

    t = now();
    check('item outside any app unit is no match',
        await wait({seconds: 2, cgroupOf: noUnit}) === null && now() - t >= 1900);
    check('item of another app is no match',
        await wait({seconds: 2, accept: ['match', 'unknown'], cgroupOf: unitOf('app-gnome-discord-7.scope')}) === null);
    check('item in the app unit -> match',
        await wait({seconds: 10, cgroupOf: unitOf('app-gnome-steam-4242.scope')}) === 'match');

    exported.unexport();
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
