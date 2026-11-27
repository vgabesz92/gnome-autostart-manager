// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import {
    parseConfig, serializeConfig, addEntries, removeEntry, updateEntry, moveEntry, moveBy, DEFAULT_ENTRY,
} from '../core/config.js';
import {suggestBackgroundArgs} from '../core/known.js';

// The ordered app list, kept in sync with the "apps" GSettings key.
export class AppStore {
    constructor(settings) {
        this._settings = settings;
        this._apps = parseConfig(settings.get_string('apps'));
        this._listeners = new Set();
        this._changedId = settings.connect('changed::apps', () => {
            this._apps = parseConfig(settings.get_string('apps'));
            for (const listener of this._listeners)
                listener(this._apps);
        });
    }

    get apps() {
        return this._apps;
    }

    has(id) {
        return this._apps.some(a => a.id === id);
    }

    subscribe(listener) {
        this._listeners.add(listener);
        return () => this._listeners.delete(listener);
    }

    _save(apps) {
        const text = serializeConfig(apps);
        if (text !== this._settings.get_string('apps'))
            this._settings.set_string('apps', text);
    }

    add(ids, mode = DEFAULT_ENTRY.mode) {
        this._save(addEntries(this._apps, ids, id => ({
            ...DEFAULT_ENTRY,
            id,
            mode,
            args: mode === 'background' ? suggestBackgroundArgs(id) : '',
        })));
    }

    remove(id) {
        this._save(removeEntry(this._apps, id));
    }

    update(id, changes) {
        this._save(updateEntry(this._apps, id, changes));
    }

    move(id, targetId, after) {
        this._save(moveEntry(this._apps, id, targetId, after));
    }

    moveBy(id, delta) {
        this._save(moveBy(this._apps, id, delta));
    }

    destroy() {
        this._settings.disconnect(this._changedId);
        this._listeners.clear();
    }
}
