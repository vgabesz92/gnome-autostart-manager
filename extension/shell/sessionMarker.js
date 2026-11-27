// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'make_directory_async');
Gio._promisify(Gio.File.prototype, 'replace_contents_bytes_async', 'replace_contents_finish');

function isError(e, code) {
    return e instanceof GLib.Error && e.matches(Gio.IOErrorEnum, code);
}

// Remembers (in the tmpfs runtime dir) which gnome-shell process already ran
// the autostart queue, so disabling and re-enabling the extension in the same
// session does not launch everything a second time.
export class SessionMarker {
    constructor(uuid) {
        this._dir = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_runtime_dir(), uuid]));
        this._file = this._dir.get_child('shell-pid');
        this._pid = String(new Gio.Credentials().get_unix_pid());
    }

    // Returns true the first time it is called in this Shell process.
    async claim(cancellable) {
        try {
            const [contents] = await this._file.load_contents_async(cancellable);
            if (new TextDecoder().decode(contents).trim() === this._pid)
                return false;
        } catch (e) {
            if (!isError(e, Gio.IOErrorEnum.NOT_FOUND))
                throw e;
        }

        try {
            await this._dir.make_directory_async(GLib.PRIORITY_DEFAULT, cancellable);
        } catch (e) {
            if (!isError(e, Gio.IOErrorEnum.EXISTS))
                throw e;
        }

        const bytes = new GLib.Bytes(new TextEncoder().encode(this._pid));
        await this._file.replace_contents_bytes_async(bytes, null, false,
            Gio.FileCreateFlags.REPLACE_DESTINATION, cancellable);
        return true;
    }
}
