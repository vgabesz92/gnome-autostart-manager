// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {createAppsPage} from './prefs/appsPage.js';
import {AppStore} from './prefs/store.js';
import {createSystemPage} from './prefs/systemPage.js';
import {createTimingPage} from './prefs/timingPage.js';

// All extensions share the preferences process, so every rule is scoped to aum-*.
const CSS = `
.aum-handle { padding: 6px 2px; }
.aum-dragging { opacity: 0.5; }
.aum-drop-above { box-shadow: inset 0 2px 0 0 var(--accent-bg-color); }
.aum-drop-below { box-shadow: inset 0 -2px 0 0 var(--accent-bg-color); }
`;

export default class AutostartManagerPrefs extends ExtensionPreferences {
    async fillPreferencesWindow(window) {
        window.set_default_size(720, 760);
        window.search_enabled = true;

        const settings = this.getSettings();
        const store = new AppStore(settings);
        const toast = title => window.add_toast(new Adw.Toast({title, timeout: 3}));

        const pages = [
            createAppsPage({window, store, toast}),
            createTimingPage({settings, store, toast}),
            createSystemPage({store, toast}),
        ];
        for (const {page} of pages)
            window.add(page);

        const provider = new Gtk.CssProvider();
        provider.load_from_string(CSS);
        const display = window.get_display();
        Gtk.StyleContext.add_provider_for_display(display, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

        window.connect('close-request', () => {
            Gtk.StyleContext.remove_provider_for_display(display, provider);
            pages.forEach(p => p.destroy());
            store.destroy();
            return false;
        });
    }
}
