// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';
import {gettext as _, ngettext} from 'resource:///org/gnome/shell/extensions/extension.js';

import {parseConfig} from '../core/config.js';
import {buildPlan, waitKind, windowAction} from '../core/plan.js';
import {displayName, lookupApp, launchEntry} from './launcher.js';
import {listTrayItems, waitForTrayItem} from './trayWatcher.js';
import {isCancelled, sleep, waitAtMost, waitForNewWindow} from './waits.js';
import {WindowWatcher} from './windowWatcher.js';

// Runs one pass of the autostart list: global delay, the immediate group in
// parallel, then the queue one by one.
export class Scheduler {
    constructor({settings, logger, notifier}) {
        this._settings = settings;
        this._logger = logger;
        this._notifier = notifier;
        this._watcher = new WindowWatcher();
        this._cancellable = null;
        this._skipDelay = null;
        this._announcement = null;
    }

    // While a run is in progress, `immediate` only cuts its global delay short.
    start({immediate = false} = {}) {
        if (this._cancellable) {
            if (immediate)
                this._skipDelay.cancel();
            return;
        }

        const cancellable = new Gio.Cancellable();
        this._cancellable = cancellable;
        this._skipDelay = new Gio.Cancellable();

        this._run(cancellable, immediate).catch(e => {
            if (!isCancelled(e))
                this._logger.error(`autostart run failed: ${e.message}`);
        }).finally(() => {
            if (this._cancellable !== cancellable)
                return;
            this._cancellable = null;
            this._skipDelay = null;
        });
    }

    stop() {
        if (!this._cancellable)
            return;
        this._cancellable.cancel();
        this._cancellable = null;
        this._skipDelay = null;
        this._withdrawAnnouncement();
    }

    async _run(cancellable, immediate) {
        const settings = this._settings;
        const apps = parseConfig(settings.get_string('apps'));
        const plan = buildPlan(apps, {queueMode: settings.get_string('queue-mode')});
        const total = plan.immediate.length + plan.queue.length;
        if (total === 0)
            return;

        const initialDelay = immediate ? 0 : settings.get_int('initial-delay');
        if (initialDelay > 0 && settings.get_boolean('notify-on-start'))
            this._announce(total, initialDelay);
        try {
            await sleep(initialDelay, cancellable, this._skipDelay);
        } finally {
            this._withdrawAnnouncement();
        }

        const failures = [];
        const runOne = (entry, wait) => this._runOne(entry, wait, cancellable).catch(e => {
            if (isCancelled(e))
                throw e;
            failures.push(displayName(entry.id));
            this._logger.warn(`${entry.id}: ${e.message}`);
        });

        const parallel = plan.immediate.map(entry => runOne(entry, null));

        const waitForPrevious = settings.get_boolean('wait-for-previous');
        const interval = settings.get_int('queue-interval');
        try {
            for (const [index, entry] of plan.queue.entries()) {
                if (index > 0)
                    await sleep(interval, cancellable);
                await runOne(entry, waitKind(entry, waitForPrevious));
            }
            await Promise.all(parallel);
        } finally {
            // When the queue is cancelled, the parallel group rejects too;
            // settle it here so those rejections are not left unhandled.
            await Promise.allSettled(parallel);
        }

        if (failures.length > 0) {
            this._notifier.show({
                title: _('Néhány alkalmazás nem indult el'),
                body: failures.join(', '),
                urgency: MessageTray.Urgency.HIGH,
            });
        }
    }

    // `wait`: 'window', 'tray' or null, see waitKind().
    async _runOne(entry, wait, cancellable) {
        await sleep(entry.delay, cancellable);

        const app = lookupApp(entry.id);
        if (this._settings.get_boolean('skip-running') && app.get_state() !== Shell.AppState.STOPPED)
            return;

        const watchSeconds = this._settings.get_int('window-watch');
        const action = windowAction(entry);
        if (action)
            this._watcher.watch(app, action, watchSeconds, entry.minimizeMs);

        const timeout = this._settings.get_int('wait-timeout');
        const windowsBefore = app.get_n_windows();
        // null when no tray host runs or it cannot be asked: then there is no
        // tray icon to look for, and windows to be closed stay minimized.
        const trayBefore = wait === 'tray' || action === 'close' ? await this._trayItems(entry, cancellable) : null;

        launchEntry(app, entry);

        if (action === 'close' && trayBefore) {
            // Only an icon from the app's own unit shows that the app stays
            // reachable once its windows are closed.
            this._trayItem(entry, trayBefore, Math.max(timeout, watchSeconds), ['match'], cancellable)
                .then(found => {
                    if (found && !cancellable.is_cancelled())
                        this._watcher.closeWindows(app);
                }, e => {
                    if (!isCancelled(e))
                        this._logger.warn(`${entry.id}: ${e.message}`);
                });
        }

        if (wait === 'window') {
            await waitForNewWindow(app, windowsBefore, timeout, cancellable);
        } else if (wait === 'tray' && trayBefore) {
            // An icon outside any app unit may well be this app's; good enough
            // to move on with the queue.
            await waitAtMost(this._trayItem(entry, trayBefore, timeout, ['match', 'unknown'], cancellable), timeout);
        }
    }

    // Tray problems must not keep an app from starting or mark it as failed:
    // they only cost the tray based waiting and closing.
    async _trayItems(entry, cancellable) {
        try {
            return await listTrayItems(cancellable);
        } catch (e) {
            if (isCancelled(e))
                throw e;
            this._logger.warn(`${entry.id}: cannot list tray icons: ${e.message}`);
            return null;
        }
    }

    async _trayItem(entry, before, seconds, accept, cancellable) {
        try {
            return await waitForTrayItem({appId: entry.id, before, seconds, accept, cancellable});
        } catch (e) {
            if (isCancelled(e))
                throw e;
            this._logger.warn(`${entry.id}: cannot watch tray icons: ${e.message}`);
            return null;
        }
    }

    _announce(total, seconds) {
        const body = ngettext(
            '%d alkalmazás indul %d másodperc múlva.',
            '%d alkalmazás indul %d másodperc múlva.',
            total).format(total, seconds);

        this._announcement = this._notifier.show({
            title: _('Automatikus indítás'),
            body,
            // The tray destroys the notification itself after an action, so
            // let go of it first instead of destroying it a second time.
            actions: [
                [_('Indítás most'), () => {
                    this._releaseAnnouncement();
                    this._skipDelay.cancel();
                }],
                [_('Kihagyás'), () => {
                    this._releaseAnnouncement();
                    this.stop();
                }],
            ],
        });
        this._announcement.connectObject('destroy', () => {
            this._announcement = null;
        }, this);
    }

    _releaseAnnouncement() {
        if (!this._announcement)
            return;
        this._announcement.disconnectObject(this);
        this._announcement = null;
    }

    _withdrawAnnouncement() {
        const notification = this._announcement;
        this._releaseAnnouncement();
        if (notification)
            notification.destroy();
    }

    destroy() {
        this.stop();
        this._watcher.destroy();
        this._watcher = null;
    }
}
