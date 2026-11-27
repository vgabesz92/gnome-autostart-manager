// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

export function setAccessibleLabel(widget, label) {
    widget.update_property([Gtk.AccessibleProperty.LABEL], [label]);
}

export function iconButton(iconName, tooltip, onClick) {
    const button = new Gtk.Button({
        icon_name: iconName,
        tooltip_text: tooltip,
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
    });
    setAccessibleLabel(button, tooltip);
    button.connect('clicked', onClick);
    return button;
}

// Row icon of a Gio.AppInfo; without an icon, the generic executable one.
export function appIcon(info) {
    return new Gtk.Image({
        gicon: info.get_icon() ?? Gio.ThemedIcon.new('application-x-executable'),
        pixel_size: 32,
        css_classes: ['lowres-icon'],
    });
}
