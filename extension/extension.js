// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {Notifier} from './shell/notifier.js';
import {Scheduler} from './shell/scheduler.js';
import {SessionMarker} from './shell/sessionMarker.js';
import {isCancelled} from './shell/waits.js';

export default class AutostartManagerExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._logger = this.getLogger();
        this._cancellable = new Gio.Cancellable();

        const icon = Gio.icon_new_for_string(`${this.path}/icons/autostart-manager-symbolic.svg`);
        this._notifier = new Notifier(this.metadata.name, icon);
        this._scheduler = new Scheduler({
            settings: this._settings,
            logger: this._logger,
            notifier: this._notifier,
        });

        // "Run now" from the preferences: no global delay, same queue rules.
        this._settings.connectObject('changed::launch-request',
            () => this._scheduler.start({immediate: true}), this);

        if (Main.layoutManager._startingUp)
            Main.layoutManager.connectObject('startup-complete', () => this._autostart(), this);
        else
            this._autostart();
    }

    _autostart() {
        const cancellable = this._cancellable;
        const marker = new SessionMarker(this.uuid);
        marker.claim(cancellable).then(first => {
            if (first && !cancellable.is_cancelled())
                this._scheduler.start();
        }).catch(e => {
            if (!isCancelled(e))
                this._logger.error(`cannot check the session marker: ${e.message}`);
        });
    }

    // The extension also runs in the unlock-dialog session mode: locking the
    // screen during the global delay or the queue would otherwise disable it
    // and silently drop the apps that have not been launched yet. It adds no
    // UI, so nothing is exposed on the lock screen.
    disable() {
        Main.layoutManager.disconnectObject(this);
        this._settings.disconnectObject(this);

        this._cancellable.cancel();
        this._cancellable = null;

        this._scheduler.destroy();
        this._scheduler = null;
        this._notifier.destroy();
        this._notifier = null;

        this._settings = null;
        this._logger = null;
    }
}
