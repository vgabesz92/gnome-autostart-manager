// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {appIcon} from './widgets.js';

function installedApps() {
    return Gio.AppInfo.get_all()
        .filter(info => info.should_show() && info.get_id())
        .sort((a, b) => a.get_display_name().localeCompare(b.get_display_name()));
}

// Searchable list of installed applications. Activating a row adds the app
// right away; the dialog stays open so several apps can be picked in a row.
export function showAppChooser(parent, store) {
    const dialog = new Adw.Dialog({
        title: _('Alkalmazás hozzáadása'),
        content_width: 460,
        content_height: 620,
    });

    const search = new Gtk.SearchEntry({
        placeholder_text: _('Keresés név vagy azonosító alapján'),
        hexpand: true,
    });
    const searchBar = new Gtk.SearchBar({child: search, search_mode_enabled: true, show_close_button: false});
    searchBar.connect_entry(search);
    searchBar.set_key_capture_widget(dialog);

    const list = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.NONE,
        css_classes: ['boxed-list'],
        valign: Gtk.Align.START,
        margin_top: 6,
        margin_bottom: 18,
        margin_start: 12,
        margin_end: 12,
    });

    const query = () => search.text.trim().toLowerCase();
    const rows = new Map();
    for (const info of installedApps()) {
        const id = info.get_id();
        const name = info.get_display_name();
        const row = new Adw.ActionRow({title: name, subtitle: id, activatable: true});
        row.add_prefix(appIcon(info));

        const added = new Gtk.Image({icon_name: 'object-select-symbolic', css_classes: ['accent']});
        row.add_suffix(added);

        const syncAdded = () => {
            const present = store.has(id);
            added.visible = present;
            row.activatable = !present;
            row.tooltip_text = present ? _('Már a listában van') : '';
        };
        syncAdded();
        row.connect('activated', () => {
            store.add([id]);
            syncAdded();
        });

        rows.set(row, {haystack: `${name} ${id}`.toLowerCase(), syncAdded});
        list.append(row);
    }

    const empty = new Adw.StatusPage({
        icon_name: 'system-search-symbolic',
        title: _('Nincs találat'),
        vexpand: true,
        visible: false,
    });

    list.set_filter_func(row => {
        const q = query();
        return !q || rows.get(row).haystack.includes(q);
    });
    search.connect('search-changed', () => {
        list.invalidate_filter();
        const q = query();
        empty.visible = q !== '' && ![...rows.values()].some(r => r.haystack.includes(q));
        list.visible = !empty.visible;
    });

    const unsubscribe = store.subscribe(() => rows.forEach(r => r.syncAdded()));
    dialog.connect('closed', () => unsubscribe());

    const content = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
    content.append(list);
    content.append(empty);
    const scrolled = new Gtk.ScrolledWindow({
        child: new Adw.Clamp({child: content, maximum_size: 600}),
        hscrollbar_policy: Gtk.PolicyType.NEVER,
        vexpand: true,
    });

    const doneButton = new Gtk.Button({label: _('Kész'), css_classes: ['suggested-action']});
    doneButton.connect('clicked', () => dialog.close());
    const header = new Adw.HeaderBar({show_end_title_buttons: false});
    header.pack_end(doneButton);

    const toolbar = new Adw.ToolbarView({content: scrolled});
    toolbar.add_top_bar(header);
    toolbar.add_top_bar(searchBar);
    dialog.child = toolbar;
    dialog.default_widget = doneButton;

    dialog.present(parent);
    search.grab_focus();
}
