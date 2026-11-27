// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

// One notification source for the extension, created on demand. The tray
// destroys a source by itself once its last notification is gone.
export class Notifier {
    constructor(title, icon) {
        this._title = title;
        this._icon = icon;
        this._source = null;
    }

    _ensureSource() {
        if (this._source)
            return this._source;

        this._source = new MessageTray.Source({title: this._title, icon: this._icon});
        this._source.connectObject('destroy', () => {
            this._source = null;
        }, this);
        Main.messageTray.add(this._source);
        return this._source;
    }

    show({title, body, actions = [], urgency = MessageTray.Urgency.NORMAL}) {
        const source = this._ensureSource();
        const notification = new MessageTray.Notification({source, title, body, urgency});
        for (const [label, callback] of actions)
            notification.addAction(label, callback);
        source.addNotification(notification);
        return notification;
    }

    destroy() {
        if (!this._source)
            return;
        this._source.disconnectObject(this);
        this._source.destroy();
        this._source = null;
    }
}
