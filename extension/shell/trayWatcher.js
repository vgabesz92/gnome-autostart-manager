// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {classifyCgroup, itemBusName} from '../core/tray.js';
import {sleep} from './waits.js';

Gio._promisify(Gio.DBusConnection.prototype, 'call');
Gio._promisify(Gio.File.prototype, 'load_contents_async');

const WATCHER_BUS = 'org.kde.StatusNotifierWatcher';
const WATCHER_PATH = '/StatusNotifierWatcher';
const WATCHER_IFACE = 'org.kde.StatusNotifierWatcher';
const POLL_SECONDS = 1;

// Errors that mean "nobody hosts tray icons" (no AppIndicator extension).
const NO_WATCHER = [
    Gio.DBusError.NAME_HAS_NO_OWNER,
    Gio.DBusError.SERVICE_UNKNOWN,
    Gio.DBusError.UNKNOWN_OBJECT,
    Gio.DBusError.UNKNOWN_INTERFACE,
    Gio.DBusError.UNKNOWN_PROPERTY,
    Gio.DBusError.UNKNOWN_METHOD,
];

function isNoWatcher(e) {
    return e instanceof GLib.Error && NO_WATCHER.some(code => e.matches(Gio.DBusError, code));
}

// Currently registered tray items, or null when no StatusNotifierWatcher runs.
export async function listTrayItems(cancellable, connection = Gio.DBus.session) {
    try {
        const reply = await connection.call(WATCHER_BUS, WATCHER_PATH, 'org.freedesktop.DBus.Properties', 'Get',
            new GLib.Variant('(ss)', [WATCHER_IFACE, 'RegisteredStatusNotifierItems']),
            new GLib.VariantType('(v)'), Gio.DBusCallFlags.NO_AUTO_START, 2000, cancellable);
        const [items] = reply.recursiveUnpack();
        return items;
    } catch (e) {
        if (isNoWatcher(e))
            return null;
        throw e;
    }
}

async function ownerCgroup(busName, cancellable, connection) {
    try {
        const reply = await connection.call('org.freedesktop.DBus', '/', 'org.freedesktop.DBus',
            'GetConnectionUnixProcessID', new GLib.Variant('(s)', [busName]),
            new GLib.VariantType('(u)'), Gio.DBusCallFlags.NONE, 2000, cancellable);
        const [pid] = reply.deepUnpack();
        const [contents] = await Gio.File.new_for_path(`/proc/${pid}/cgroup`).load_contents_async(cancellable);
        return new TextDecoder().decode(contents);
    } catch (e) {
        // The item's owner may already be gone; then it cannot be attributed.
        if (e instanceof GLib.Error &&
            (e.matches(Gio.DBusError, Gio.DBusError.NAME_HAS_NO_OWNER) ||
             e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)))
            return '';
        throw e;
    }
}

// Resolves with the class ('match' or 'unknown', see classifyCgroup()) of the
// first tray item that is not in `before` and whose class is in `accept`, or
// with null after `seconds`. `cgroupOf` maps an item's bus name to the
// /proc/<pid>/cgroup text of its owner.
export async function waitForTrayItem({
    appId, before, seconds, cancellable, accept = ['match'],
    connection = Gio.DBus.session, cgroupOf = ownerCgroup,
}) {
    const known = new Set(before);
    const deadline = GLib.get_monotonic_time() + seconds * 1000000;

    while (GLib.get_monotonic_time() < deadline) {
        await sleep(POLL_SECONDS, cancellable);
        const items = await listTrayItems(cancellable, connection);
        if (items === null)
            return null;

        for (const item of items.filter(i => !known.has(i))) {
            known.add(item);
            const cgroup = await cgroupOf(itemBusName(item), cancellable, connection);
            const kind = classifyCgroup(cgroup, appId);
            if (accept.includes(kind))
                return kind;
        }
    }
    return null;
}
