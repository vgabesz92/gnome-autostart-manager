// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {showAppChooser} from './appChooser.js';
import {createAppRow} from './appRow.js';

export function createAppsPage({window, store, toast}) {
    const page = new Adw.PreferencesPage({
        title: _('Alkalmazások'),
        icon_name: 'view-list-bullet-symbolic',
    });

    const group = new Adw.PreferencesGroup({
        title: _('Indítási sorrend'),
        description: _('Húzd a fogantyúnál fogva az elemeket. Ebben a sorrendben indulnak, a várólista szerint.'),
    });
    page.add(group);

    const addButton = new Gtk.Button({
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
        child: new Adw.ButtonContent({icon_name: 'list-add-symbolic', label: _('Hozzáadás')}),
    });
    addButton.connect('clicked', () => showAppChooser(window, store));
    group.set_header_suffix(addButton);

    const emptyRow = new Adw.ActionRow({
        title: _('Még nincs alkalmazás a listában'),
        subtitle: _('Adj hozzá telepített alkalmazásokat a Hozzáadás gombbal'),
        css_classes: ['dimmed'],
    });

    const expanded = new Set();
    let rows = [];

    const render = apps => {
        for (const {row} of rows)
            group.remove(row);
        if (emptyRow.get_parent())
            group.remove(emptyRow);

        rows = apps.map((entry, index) => createAppRow({
            entry,
            index,
            count: apps.length,
            store,
            toast,
            expanded: expanded.has(entry.id),
            onExpandedChanged: (id, isExpanded) => {
                if (isExpanded)
                    expanded.add(id);
                else
                    expanded.delete(id);
            },
        }));
        for (const {row} of rows)
            group.add(row);
        if (rows.length === 0)
            group.add(emptyRow);
    };

    // Rebuild only when the order or membership changed; otherwise update the
    // existing rows in place so focus and expansion survive edits.
    const onChanged = apps => {
        const sameOrder = apps.length === rows.length && apps.every((a, i) => a.id === rows[i].id);
        if (sameOrder)
            apps.forEach((entry, i) => rows[i].sync(entry, i, apps.length));
        else
            render(apps);
    };

    render(store.apps);
    const unsubscribe = store.subscribe(onChanged);

    return {page, destroy: unsubscribe};
}
