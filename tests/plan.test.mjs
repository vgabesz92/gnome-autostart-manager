// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import {test} from 'node:test';
import assert from 'node:assert/strict';

import {buildPlan, waitKind, estimateSeconds, windowAction, shouldReminimize} from '../extension/core/plan.js';
import {DEFAULT_ENTRY} from '../extension/core/config.js';
import {suggestBackgroundArgs} from '../extension/core/known.js';

const e = (id, extra = {}) => ({...DEFAULT_ENTRY, id: `${id}.desktop`, ...extra});

test('sequential mode: skipQueue entries start immediately, disabled ones never', () => {
    const plan = buildPlan([e('a'), e('b', {skipQueue: true}), e('c', {enabled: false}), e('d')], {queueMode: 'sequential'});
    assert.deepEqual(plan.immediate.map(x => x.id), ['b.desktop']);
    assert.deepEqual(plan.queue.map(x => x.id), ['a.desktop', 'd.desktop']);
});

test('parallel mode puts everything in the immediate group', () => {
    const plan = buildPlan([e('a'), e('b')], {queueMode: 'parallel'});
    assert.equal(plan.immediate.length, 2);
    assert.equal(plan.queue.length, 0);
});

test('queue waits for a window, or a tray icon for background apps', () => {
    assert.equal(waitKind(e('a'), true), 'window');
    assert.equal(waitKind(e('a', {mode: 'minimized'}), true), 'window');
    assert.equal(waitKind(e('a', {mode: 'background'}), true), 'tray');
    assert.equal(waitKind(e('a'), false), null);
});

test('re-minimize within the per-app time, up to the cap', () => {
    assert.equal(shouldReminimize(500, 0, 4000), true);
    assert.equal(shouldReminimize(4000, 5, 4000), true);
    assert.equal(shouldReminimize(4001, 0, 4000), false);
    assert.equal(shouldReminimize(9000, 0, 10000), true);
    assert.equal(shouldReminimize(1, 0, 0), false);
    assert.equal(shouldReminimize(100, 20, 4000), false);
});

test('estimate: initial delay + per-app delays + intervals', () => {
    const apps = [e('a', {delay: 2}), e('b'), e('c', {delay: 1}), e('d', {skipQueue: true, delay: 30})];
    assert.equal(estimateSeconds(apps, {queueMode: 'sequential', initialDelay: 10, interval: 5}), 10 + 30);
    assert.equal(estimateSeconds(apps.slice(0, 3), {queueMode: 'sequential', initialDelay: 10, interval: 5}), 10 + 3 + 10);
    assert.equal(estimateSeconds(apps, {queueMode: 'parallel', initialDelay: 10, interval: 5}), 10 + 30);
    assert.equal(estimateSeconds([], {queueMode: 'parallel', initialDelay: 10, interval: 5}), 0);
});

test('window action per mode', () => {
    assert.equal(windowAction(e('a')), null);
    assert.equal(windowAction(e('a', {mode: 'minimized'})), 'minimize');
    assert.equal(windowAction(e('a', {mode: 'background'})), 'minimize');
    assert.equal(windowAction(e('a', {mode: 'background', closeWindow: true})), 'close');
});

test('known background switches', () => {
    assert.equal(suggestBackgroundArgs('steam.desktop'), '-silent');
    assert.equal(suggestBackgroundArgs('org.keepassxc.KeePassXC.desktop'), '--minimized');
    assert.equal(suggestBackgroundArgs('org.openrgb.OpenRGB.desktop'), '--startminimized');
    assert.equal(suggestBackgroundArgs('com.github.wwmm.easyeffects.desktop'), '--hide-window');
    assert.equal(suggestBackgroundArgs('org.gnome.Nautilus.desktop'), '');
});
