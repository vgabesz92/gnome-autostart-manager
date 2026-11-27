// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';

import {hasKey} from '../common/keyFile.js';
import {buildExec} from '../core/exec.js';

const GROUP = GLib.KEY_FILE_DESKTOP_GROUP;

// A launchable copy of the desktop entry at `path` with `args` appended to Exec.
export function appInfoWithArgs(path, args) {
    const keyFile = new GLib.KeyFile();
    keyFile.load_from_file(path, GLib.KeyFileFlags.NONE);
    const exec = keyFile.get_string(GROUP, GLib.KEY_FILE_DESKTOP_KEY_EXEC);
    keyFile.set_string(GROUP, GLib.KEY_FILE_DESKTOP_KEY_EXEC, buildExec(exec, args));

    // D-Bus activation ignores Exec, so the arguments would be lost.
    if (hasKey(keyFile, GROUP, GLib.KEY_FILE_DESKTOP_KEY_DBUS_ACTIVATABLE))
        keyFile.remove_key(GROUP, GLib.KEY_FILE_DESKTOP_KEY_DBUS_ACTIVATABLE);

    const info = GioUnix.DesktopAppInfo.new_from_keyfile(keyFile);
    if (!info)
        throw new Error(`the desktop entry ${path} is not launchable`);
    return info;
}
