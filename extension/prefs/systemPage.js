// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {getBoolean, hasKey} from '../common/keyFile.js';
import {appIcon, iconButton, setAccessibleLabel} from './widgets.js';

const GROUP = GLib.KEY_FILE_DESKTOP_GROUP;
const ENABLED_KEY = 'X-GNOME-Autostart-enabled';
const KEYFILE_FLAGS = GLib.KeyFileFlags.KEEP_COMMENTS | GLib.KeyFileFlags.KEEP_TRANSLATIONS;

function autostartDir() {
    return Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_config_dir(), 'autostart']));
}

function isReadError(e) {
    return e instanceof GLib.Error &&
        (e.domain === GLib.key_file_error_quark() || e.domain === GLib.file_error_quark());
}

// Reads ~/.config/autostart/*.desktop. Unreadable files are listed as broken.
function listEntries() {
    const dir = autostartDir();
    if (!dir.query_exists(null))
        return [];

    const entries = [];
    const enumerator = dir.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
    for (let info = enumerator.next_file(null); info; info = enumerator.next_file(null)) {
        const name = info.get_name();
        if (!name.endsWith('.desktop'))
            continue;

        const path = dir.get_child(name).get_path();
        const keyFile = new GLib.KeyFile();
        try {
            keyFile.load_from_file(path, KEYFILE_FLAGS);
        } catch (e) {
            if (!isReadError(e))
                throw e;
            entries.push({name, path, broken: true});
            continue;
        }

        const hidden = getBoolean(keyFile, GROUP, GLib.KEY_FILE_DESKTOP_KEY_HIDDEN, false);
        entries.push({
            name,
            path,
            broken: false,
            title: hasKey(keyFile, GROUP, GLib.KEY_FILE_DESKTOP_KEY_NAME)
                ? keyFile.get_locale_string(GROUP, GLib.KEY_FILE_DESKTOP_KEY_NAME, null)
                : name,
            enabled: !hidden && getBoolean(keyFile, GROUP, ENABLED_KEY, true),
            app: GioUnix.DesktopAppInfo.new(name),
        });
    }
    enumerator.close(null);
    return entries.sort((a, b) => a.name.localeCompare(b.name));
}

function setEntryEnabled(path, enabled) {
    const keyFile = new GLib.KeyFile();
    keyFile.load_from_file(path, KEYFILE_FLAGS);
    keyFile.set_boolean(GROUP, ENABLED_KEY, enabled);
    if (enabled && hasKey(keyFile, GROUP, GLib.KEY_FILE_DESKTOP_KEY_HIDDEN))
        keyFile.remove_key(GROUP, GLib.KEY_FILE_DESKTOP_KEY_HIDDEN);
    keyFile.save_to_file(path);
}

function trySetEntryEnabled(path, enabled, toast) {
    try {
        setEntryEnabled(path, enabled);
        return true;
    } catch (e) {
        if (!isReadError(e))
            throw e;
        toast(_('Nem sikerült módosítani: %s').format(e.message));
        return false;
    }
}

export function createSystemPage({store, toast}) {
    const page = new Adw.PreferencesPage({
        title: _('Rendszer'),
        icon_name: 'emblem-system-symbolic',
    });

    const group = new Adw.PreferencesGroup({
        title: _('XDG automatikus indítás'),
        description: _('A ~/.config/autostart bejegyzései, ezeket a GNOME maga indítja. Ha egy alkalmazás itt is és ' +
            'a kiegészítőben is be van kapcsolva, kétszer indulhat. Az „Átvétel” felveszi a listára és itt kikapcsolja.'),
    });
    page.add(group);

    group.set_header_suffix(iconButton('view-refresh-symbolic', _('Frissítés'), () => refresh()));

    let rows = [];

    const createRow = entry => {
        if (entry.broken) {
            return new Adw.ActionRow({
                title: entry.name,
                subtitle: _('Hibás bejegyzés, nem olvasható'),
                css_classes: ['dimmed'],
            });
        }

        const row = new Adw.ActionRow({title: entry.title});
        const managed = entry.app && store.has(entry.app.get_id());
        const conflict = managed && entry.enabled;
        row.subtitle = conflict
            ? _('Kétszer indulhat el: a kiegészítő listáján is szerepel')
            : entry.name;

        if (conflict)
            row.add_prefix(new Gtk.Image({icon_name: 'dialog-warning-symbolic', css_classes: ['warning']}));
        if (entry.app)
            row.add_prefix(appIcon(entry.app));

        const takeOver = new Gtk.Button({
            label: managed ? _('Kikapcsolás itt') : _('Átvétel'),
            valign: Gtk.Align.CENTER,
            sensitive: Boolean(entry.app) && (!managed || entry.enabled),
            tooltip_text: entry.app ? '' : _('Nincs hozzá telepített alkalmazás'),
        });
        takeOver.connect('clicked', () => {
            if (!trySetEntryEnabled(entry.path, false, toast))
                return;
            if (!managed)
                store.add([entry.app.get_id()]);
            toast(_('%s mostantól a kiegészítővel indul').format(entry.title));
            refresh();
        });
        row.add_suffix(takeOver);

        const toggle = new Gtk.Switch({active: entry.enabled, valign: Gtk.Align.CENTER});
        setAccessibleLabel(toggle, _('GNOME automatikus indítás'));
        toggle.connect('notify::active', () => {
            if (toggle.active === entry.enabled)
                return;
            trySetEntryEnabled(entry.path, toggle.active, toast);
            refresh();
        });
        row.add_suffix(toggle);
        return row;
    };

    const refresh = () => {
        for (const row of rows)
            group.remove(row);
        const entries = listEntries();
        rows = entries.length > 0
            ? entries.map(createRow)
            : [new Adw.ActionRow({title: _('Nincs bejegyzés'), css_classes: ['dimmed']})];
        for (const row of rows)
            group.add(row);
    };

    refresh();
    const unsubscribe = store.subscribe(refresh);

    return {page, destroy: unsubscribe};
}
