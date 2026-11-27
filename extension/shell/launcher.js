// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Shell from 'gi://Shell';

import {appInfoWithArgs} from './desktopEntry.js';

export function lookupApp(id) {
    const app = Shell.AppSystem.get_default().lookup_app(id);
    if (!app)
        throw new Error(`no installed application with ID ${id}`);
    return app;
}

// Human readable name for messages; falls back to the desktop ID.
export function displayName(id) {
    const app = Shell.AppSystem.get_default().lookup_app(id);
    return app ? app.get_name() : id;
}

// Without extra arguments the app goes through Shell.App, exactly like the
// dash would start it. With arguments a copy of its desktop entry is launched
// with a modified Exec line; the window still maps to the same Shell.App.
export function launchEntry(app, entry) {
    const args = entry.args.trim();
    if (!args) {
        app.launch(0, -1, Shell.AppLaunchGpu.APP_PREF);
        return;
    }

    const info = appInfoWithArgs(app.get_app_info().get_filename(), args);
    info.launch([], global.create_app_launch_context(0, -1));
}
