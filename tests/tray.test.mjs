// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import {test} from 'node:test';
import assert from 'node:assert/strict';

import {itemBusName, appUnitFromCgroup, appIdFromUnit, classifyCgroup} from '../extension/core/tray.js';

const cg = unit => `0::/user.slice/user-1000.slice/user@1000.service/app.slice/${unit}\n`;

test('bus name of a registered item', () => {
    assert.equal(itemBusName(':1.42/StatusNotifierItem'), ':1.42');
    assert.equal(itemBusName(':1.95/org/ayatana/NotificationItem/steam'), ':1.95');
    assert.equal(itemBusName('org.kde.StatusNotifierItem-1234-1'), 'org.kde.StatusNotifierItem-1234-1');
});

test('app unit is found, still escaped', () => {
    assert.equal(appUnitFromCgroup(cg('app-gnome-steam-4242.scope')), 'app-gnome-steam-4242.scope');
    assert.equal(appUnitFromCgroup(cg('app-gnome-signal\\x2ddesktop-77.scope')), 'app-gnome-signal\\x2ddesktop-77.scope');
    assert.equal(appUnitFromCgroup('0::/user.slice/user-1000.slice/session-2.scope\n'), null);
    assert.equal(appUnitFromCgroup('1:name=systemd:/user.slice/app.slice/app-gnome-steam-1.scope\n0::/\n'),
        'app-gnome-steam-1.scope');
});

test('application ID of a unit', () => {
    assert.equal(appIdFromUnit('app-gnome-org.qbittorrent.qBittorrent-2574.scope'), 'org.qbittorrent.qBittorrent');
    assert.equal(appIdFromUnit('app-org.chromium.Chromium-8236.scope'), 'org.chromium.Chromium');
    assert.equal(appIdFromUnit('app-gnome-signal\\x2ddesktop-77.scope'), 'signal-desktop');
    assert.equal(appIdFromUnit('app-nextcloud@autostart.service'), 'nextcloud');
    assert.equal(appIdFromUnit('app-gnome-org.gnome.Foo.service'), 'org.gnome.Foo');
});

test('classification against the app ID', () => {
    assert.equal(classifyCgroup(cg('app-gnome-discord\\x2dcanary-5.scope'), 'discord.desktop'), 'other');
    assert.equal(classifyCgroup(cg('app-gnome-discord-5.scope'), 'discord-canary.desktop'), 'other');
    assert.equal(classifyCgroup(cg('app-gnome-steam-4242.scope'), 'steam.desktop'), 'match');
    assert.equal(classifyCgroup(cg('app-flatpak-com.discordapp.Discord-12.scope'), 'com.discordapp.Discord.desktop'), 'match');
    assert.equal(classifyCgroup(cg('app-gnome-signal\\x2ddesktop-77.scope'), 'signal-desktop.desktop'), 'match');
    assert.equal(classifyCgroup(cg('app-nextcloud@autostart.service'), 'nextcloud.desktop'), 'match');
    assert.equal(classifyCgroup(cg('app-gnome-nextcloud-9.scope'), 'steam.desktop'), 'other');
    assert.equal(classifyCgroup('0::/user.slice/user-1000.slice/session-2.scope\n', 'steam.desktop'), 'unknown');
});
