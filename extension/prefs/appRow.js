// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import GioUnix from 'gi://GioUnix';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk';
import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {MODES, MAX_ENTRY_DELAY, MAX_MINIMIZE_MS} from '../core/config.js';
import {windowAction} from '../core/plan.js';
import {isValidArgs} from '../core/exec.js';
import {suggestBackgroundArgs} from '../core/known.js';
import {appIcon, iconButton, setAccessibleLabel} from './widgets.js';

function modeLabels() {
    return {
        window: _('Ablakban'),
        minimized: _('Minimalizálva (dock / tálca)'),
        background: _('Háttérben (rendszertálca)'),
    };
}

function modeDescriptions() {
    return {
        window: _('Normál ablakkal indul.'),
        minimized: _('Elindul, az ablaka rögtön a dockra / tálcára kerül.'),
        background: _('Ablak nélkül, csak tálcaikonnal indul (AppIndicator kiegészítő kell hozzá).'),
    };
}

// Builds one expandable row of the autostart list. `sync(entry, index, count)`
// refreshes the widgets in place when the value changed outside the row.
export function createAppRow({entry, index, count, store, toast, expanded, onExpandedChanged}) {
    const info = GioUnix.DesktopAppInfo.new(entry.id);
    const labels = modeLabels();
    const descriptions = modeDescriptions();
    let current = entry;

    const row = new Adw.ExpanderRow({
        title: info ? info.get_display_name() : entry.id,
        expanded,
    });
    row.connect('notify::expanded', () => onExpandedChanged(entry.id, row.expanded));

    const handle = new Gtk.Image({
        icon_name: 'list-drag-handle-symbolic',
        css_classes: ['dimmed', 'aum-handle'],
        tooltip_text: _('Húzd a sorrend módosításához'),
    });
    handle.set_cursor_from_name('grab');
    const position = new Gtk.Label({css_classes: ['numeric', 'dimmed'], width_chars: 2, xalign: 1});
    const icon = info
        ? appIcon(info)
        : new Gtk.Image({icon_name: 'dialog-warning-symbolic', pixel_size: 32, css_classes: ['lowres-icon']});
    row.add_prefix(handle);
    row.add_prefix(position);
    row.add_prefix(icon);

    const enabledSwitch = new Gtk.Switch({valign: Gtk.Align.CENTER});
    setAccessibleLabel(enabledSwitch, _('Automatikus indítás bekapcsolva'));
    enabledSwitch.connect('notify::active', () => {
        if (enabledSwitch.active !== current.enabled)
            store.update(entry.id, {enabled: enabledSwitch.active});
    });
    row.add_suffix(enabledSwitch);

    const modeRow = new Adw.ComboRow({
        title: _('Indulás módja'),
        model: Gtk.StringList.new(MODES.map(m => labels[m])),
    });
    modeRow.connect('notify::selected', () => {
        const mode = MODES[modeRow.selected];
        if (mode === current.mode)
            return;
        const changes = {mode};
        const suggested = suggestBackgroundArgs(entry.id);
        if (mode === 'background' && !current.args && suggested) {
            changes.args = suggested;
            toast(_('Javasolt háttér-kapcsoló beállítva: %s').format(suggested));
        }
        store.update(entry.id, changes);
    });
    row.add_row(modeRow);

    const argsRow = new Adw.EntryRow({
        title: _('Extra parancssori kapcsolók'),
        show_apply_button: true,
        text: entry.args,
    });
    argsRow.connect('changed', () => argsRow.remove_css_class('error'));
    argsRow.connect('apply', () => {
        if (!isValidArgs(argsRow.text)) {
            argsRow.add_css_class('error');
            toast(_('Lezáratlan idézőjel a kapcsolókban'));
            return;
        }
        store.update(entry.id, {args: argsRow.text.trim()});
    });
    row.add_row(argsRow);

    const closeRow = new Adw.SwitchRow({
        title: _('Felbukkanó ablak bezárása'),
        subtitle: _('Ha a kapcsolók ellenére ablakot nyit, bezárja, amint megjelent a tálcaikonja. ' +
            'Tálcaikon nélkül a dockra minimalizálja.'),
    });
    closeRow.connect('notify::active', () => {
        if (closeRow.active !== current.closeWindow)
            store.update(entry.id, {closeWindow: closeRow.active});
    });
    row.add_row(closeRow);

    const minimizeRow = new Adw.SpinRow({
        title: _('Újraminimalizálás ideje (ms)'),
        subtitle: _('Az első minimalizálástól ennyi ideig minimalizálja újra, ha az alkalmazás visszahozza az ablakot. 0 = csak egyszer.'),
        adjustment: new Gtk.Adjustment({lower: 0, upper: MAX_MINIMIZE_MS, step_increment: 500, page_increment: 5000}),
    });
    minimizeRow.connect('notify::value', () => {
        const minimizeMs = Math.round(minimizeRow.value);
        if (minimizeMs !== current.minimizeMs)
            store.update(entry.id, {minimizeMs});
    });
    row.add_row(minimizeRow);

    const delayRow = new Adw.SpinRow({
        title: _('Saját késleltetés (mp)'),
        subtitle: _('Amikor sorra kerül, ennyit vár még az indítás előtt'),
        adjustment: new Gtk.Adjustment({lower: 0, upper: MAX_ENTRY_DELAY, step_increment: 1, page_increment: 10}),
    });
    delayRow.connect('notify::value', () => {
        const delay = Math.round(delayRow.value);
        if (delay !== current.delay)
            store.update(entry.id, {delay});
    });
    row.add_row(delayRow);

    const skipRow = new Adw.SwitchRow({
        title: _('Várólista megkerülése'),
        subtitle: _('A globális késleltetés után azonnal indul, a többivel párhuzamosan'),
    });
    skipRow.connect('notify::active', () => {
        if (skipRow.active !== current.skipQueue)
            store.update(entry.id, {skipQueue: skipRow.active});
    });
    row.add_row(skipRow);

    // Keyboard alternative to drag and drop, plus removal.
    const orderRow = new Adw.ActionRow({title: _('Sorrend')});
    const upButton = iconButton('go-up-symbolic', _('Feljebb'), () => store.moveBy(entry.id, -1));
    const downButton = iconButton('go-down-symbolic', _('Lejjebb'), () => store.moveBy(entry.id, 1));
    orderRow.add_suffix(upButton);
    orderRow.add_suffix(downButton);
    row.add_row(orderRow);

    const removeRow = new Adw.ButtonRow({title: _('Eltávolítás a listából'), css_classes: ['destructive-action']});
    removeRow.connect('activated', () => {
        store.remove(entry.id);
        toast(_('%s eltávolítva').format(row.title));
    });
    row.add_row(removeRow);

    // Drag source on the handle.
    const dragSource = new Gtk.DragSource({actions: Gdk.DragAction.MOVE});
    let hotX = 0;
    let hotY = 0;
    dragSource.connect('prepare', (_source, x, y) => {
        const [, point] = handle.compute_point(row, new Graphene.Point({x, y}));
        hotX = point.x;
        hotY = point.y;
        return Gdk.ContentProvider.new_for_value(entry.id);
    });
    dragSource.connect('drag-begin', (_source, drag) => {
        const list = new Gtk.ListBox({css_classes: ['boxed-list']});
        list.set_size_request(row.get_width(), -1);
        const copy = new Adw.ActionRow({title: row.title, subtitle: row.subtitle});
        const copyIcon = icon.gicon ? new Gtk.Image({gicon: icon.gicon}) : new Gtk.Image({icon_name: icon.icon_name});
        copyIcon.pixel_size = 32;
        copy.add_prefix(copyIcon);
        list.append(copy);
        Gtk.DragIcon.get_for_drag(drag).set_child(list);
        drag.set_hotspot(hotX, hotY);
        row.add_css_class('aum-dragging');
    });
    dragSource.connect('drag-end', () => row.remove_css_class('aum-dragging'));
    handle.add_controller(dragSource);

    // Drop target on the whole row: upper half inserts before, lower half after.
    const dropTarget = Gtk.DropTarget.new(GObject.TYPE_STRING, Gdk.DragAction.MOVE);
    const clearIndicator = () => {
        row.remove_css_class('aum-drop-above');
        row.remove_css_class('aum-drop-below');
    };
    dropTarget.connect('motion', (_target, _x, y) => {
        const after = y > row.get_height() / 2;
        row.add_css_class(after ? 'aum-drop-below' : 'aum-drop-above');
        row.remove_css_class(after ? 'aum-drop-above' : 'aum-drop-below');
        return Gdk.DragAction.MOVE;
    });
    dropTarget.connect('leave', clearIndicator);
    dropTarget.connect('drop', (_target, value, _x, y) => {
        clearIndicator();
        if (value === entry.id)
            return false;
        store.move(value, entry.id, y > row.get_height() / 2);
        return true;
    });
    row.add_controller(dropTarget);

    const sync = (next, nextIndex, nextCount) => {
        // Text that differs from the last saved value is an edit not applied
        // yet; a change to another field of the row must not throw it away.
        if (argsRow.text.trim() === current.args && next.args !== current.args)
            argsRow.text = next.args;
        current = next;
        position.label = `${nextIndex + 1}.`;
        upButton.sensitive = nextIndex > 0;
        downButton.sensitive = nextIndex < nextCount - 1;

        if (enabledSwitch.active !== next.enabled)
            enabledSwitch.active = next.enabled;
        const selected = MODES.indexOf(next.mode);
        if (modeRow.selected !== selected)
            modeRow.selected = selected;
        modeRow.subtitle = descriptions[next.mode];
        if (closeRow.active !== next.closeWindow)
            closeRow.active = next.closeWindow;
        closeRow.visible = next.mode === 'background';
        if (minimizeRow.value !== next.minimizeMs)
            minimizeRow.value = next.minimizeMs;
        minimizeRow.visible = windowAction(next) !== null;
        if (delayRow.value !== next.delay)
            delayRow.value = next.delay;
        if (skipRow.active !== next.skipQueue)
            skipRow.active = next.skipQueue;

        const parts = [];
        if (!info)
            parts.push(_('Nincs telepítve'));
        else if (!next.enabled)
            parts.push(_('Kikapcsolva'));
        parts.push(labels[next.mode]);
        if (next.delay > 0)
            parts.push(_('+%d mp').format(next.delay));
        if (next.skipQueue)
            parts.push(_('soron kívül'));
        row.subtitle = parts.join(' · ');
    };
    sync(entry, index, count);

    return {id: entry.id, row, sync};
}
