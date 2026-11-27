// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {QUEUE_MODES} from '../core/config.js';
import {estimateSeconds} from '../core/plan.js';

function spinRow(settings, key, title, subtitle, upper, lower = 0) {
    const row = new Adw.SpinRow({
        title,
        subtitle,
        adjustment: new Gtk.Adjustment({lower, upper, step_increment: 1, page_increment: 10}),
    });
    settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

function switchRow(settings, key, title, subtitle) {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

export function createTimingPage({settings, store, toast}) {
    const page = new Adw.PreferencesPage({
        title: _('Időzítés'),
        icon_name: 'alarm-symbolic',
    });
    const handlers = [];

    const loginGroup = new Adw.PreferencesGroup({title: _('Bejelentkezés után')});
    loginGroup.add(spinRow(settings, 'initial-delay', _('Globális késleltetés (mp)'),
        _('A munkamenet betöltése után ennyit vár, mielőtt bármit elindítana'), 600));
    loginGroup.add(switchRow(settings, 'notify-on-start', _('Értesítés az indulás előtt'),
        _('„Indítás most” és „Kihagyás” gombokkal, ha van globális késleltetés')));
    page.add(loginGroup);

    const queueGroup = new Adw.PreferencesGroup({
        title: _('Várólista'),
        description: _('Sorban indítva az alkalmazások nem terhelik egyszerre a rendszert.'),
    });
    const modeRow = new Adw.ComboRow({
        title: _('Indítás módja'),
        model: Gtk.StringList.new([_('Sorban, egymás után'), _('Egyszerre mind')]),
    });
    const syncMode = () => {
        const index = Math.max(0, QUEUE_MODES.indexOf(settings.get_string('queue-mode')));
        if (modeRow.selected !== index)
            modeRow.selected = index;
    };
    syncMode();
    modeRow.connect('notify::selected', () => {
        const value = QUEUE_MODES[modeRow.selected];
        if (value !== settings.get_string('queue-mode'))
            settings.set_string('queue-mode', value);
    });
    handlers.push(settings.connect('changed::queue-mode', syncMode));
    queueGroup.add(modeRow);

    const intervalRow = spinRow(settings, 'queue-interval', _('Időköz két indítás között (mp)'),
        _('Az előző indítása (vagy ablakának megjelenése) után ennyit vár'), 300);
    const waitRow = switchRow(settings, 'wait-for-previous', _('Megvárja az előző ablakát'),
        _('A következő csak akkor indul, ha az előzőnek megjelent az ablaka, háttérben indulónál a tálcaikonja (ehhez AppIndicator kiegészítő kell).'));
    const timeoutRow = spinRow(settings, 'wait-timeout', _('Legfeljebb ennyit vár (mp)'),
        _('Ha addig sem jelenik meg ablak vagy tálcaikon, továbblép'), 300, 1);
    for (const row of [intervalRow, waitRow, timeoutRow])
        queueGroup.add(row);
    page.add(queueGroup);

    const syncSensitivity = () => {
        const sequential = settings.get_string('queue-mode') === 'sequential';
        intervalRow.sensitive = sequential;
        waitRow.sensitive = sequential;
        timeoutRow.sensitive = sequential && settings.get_boolean('wait-for-previous');
    };
    syncSensitivity();
    handlers.push(settings.connect('changed::queue-mode', syncSensitivity));
    handlers.push(settings.connect('changed::wait-for-previous', syncSensitivity));

    const behaviourGroup = new Adw.PreferencesGroup({title: _('Viselkedés')});
    behaviourGroup.add(switchRow(settings, 'skip-running', _('Futó alkalmazás kihagyása'),
        _('Ha már fut (például munkamenet-visszaállítás miatt), nem indítja újra')));
    behaviourGroup.add(spinRow(settings, 'window-watch', _('Ablakfigyelés ideje (mp)'),
        _('Indítás után ennyi ideig minimalizálja vagy zárja be a megjelenő ablakokat'), 120, 3));
    page.add(behaviourGroup);

    const testGroup = new Adw.PreferencesGroup({title: _('Kipróbálás')});
    const estimateRow = new Adw.ActionRow({title: _('Becsült idő az utolsó indításig')});
    const estimateLabel = new Gtk.Label({css_classes: ['numeric', 'dimmed']});
    estimateRow.add_suffix(estimateLabel);
    const syncEstimate = () => {
        const seconds = estimateSeconds(store.apps, {
            queueMode: settings.get_string('queue-mode'),
            initialDelay: settings.get_int('initial-delay'),
            interval: settings.get_int('queue-interval'),
        });
        estimateLabel.label = _('legalább %d mp').format(seconds);
    };
    syncEstimate();
    for (const key of ['queue-mode', 'initial-delay', 'queue-interval'])
        handlers.push(settings.connect(`changed::${key}`, syncEstimate));
    const unsubscribe = store.subscribe(syncEstimate);
    testGroup.add(estimateRow);

    const runRow = new Adw.ButtonRow({
        title: _('Indítás most'),
        start_icon_name: 'media-playback-start-symbolic',
    });
    runRow.connect('activated', () => {
        settings.set_int('launch-request', settings.get_int('launch-request') + 1);
        toast(_('Indítás kérve: a globális késleltetés kimarad, a már futó lista folytatódik'));
    });
    testGroup.add(runRow);
    page.add(testGroup);

    const destroy = () => {
        handlers.forEach(id => settings.disconnect(id));
        unsubscribe();
    };
    return {page, destroy};
}
