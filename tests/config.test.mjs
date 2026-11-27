// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import {test} from 'node:test';
import assert from 'node:assert/strict';

import {
    parseConfig, serializeConfig, addEntries, removeEntry, updateEntry, moveEntry, moveBy, DEFAULT_ENTRY,
} from '../extension/core/config.js';

const ids = apps => apps.map(a => a.id);
const make = (...names) => names.map(n => ({...DEFAULT_ENTRY, id: `${n}.desktop`}));

test('invalid JSON gives an empty list', () => {
    assert.deepEqual(parseConfig('{nope'), []);
    assert.deepEqual(parseConfig('{}'), []);
});

test('entries are normalized, deduplicated and non-desktop ids dropped', () => {
    const text = JSON.stringify({version: 1, apps: [
        {id: 'a.desktop', mode: 'bogus', delay: 9999},
        {id: 'a.desktop'},
        {id: 'not-an-app'},
        {id: 'b.desktop', delay: '-5', enabled: false},
    ]});
    const apps = parseConfig(text);
    assert.deepEqual(ids(apps), ['a.desktop', 'b.desktop']);
    assert.equal(apps[0].mode, 'window');
    assert.equal(apps[0].delay, 600);
    assert.equal(apps[1].delay, 0);
    assert.equal(apps[1].enabled, false);
    assert.equal(apps[0].minimizeMs, 4000);
});

test('minimizeMs is clamped to 0-60000', () => {
    const text = JSON.stringify({apps: [{id: 'a.desktop', minimizeMs: 999999}, {id: 'b.desktop', minimizeMs: -1}]});
    assert.deepEqual(parseConfig(text).map(a => a.minimizeMs), [60000, 0]);
});

test('serialize/parse round trip keeps order and values', () => {
    const apps = updateEntry(make('a', 'b'), 'b.desktop', {mode: 'background', args: '-silent', delay: 4});
    assert.deepEqual(parseConfig(serializeConfig(apps)), apps);
});

test('addEntries skips duplicates and appends at the end', () => {
    const apps = addEntries(make('a'), ['b.desktop', 'a.desktop', 'c.desktop']);
    assert.deepEqual(ids(apps), ['a.desktop', 'b.desktop', 'c.desktop']);
});

test('removeEntry', () => {
    assert.deepEqual(ids(removeEntry(make('a', 'b'), 'a.desktop')), ['b.desktop']);
});

test('moveEntry before and after a target', () => {
    const apps = make('a', 'b', 'c', 'd');
    assert.deepEqual(ids(moveEntry(apps, 'd.desktop', 'a.desktop')), ['d', 'a', 'b', 'c'].map(n => `${n}.desktop`));
    assert.deepEqual(ids(moveEntry(apps, 'a.desktop', 'c.desktop', true)), ['b', 'c', 'a', 'd'].map(n => `${n}.desktop`));
    assert.equal(moveEntry(apps, 'a.desktop', 'a.desktop'), apps);
    assert.equal(moveEntry(apps, 'x.desktop', 'a.desktop'), apps);
});

test('moveBy respects the bounds', () => {
    const apps = make('a', 'b', 'c');
    assert.deepEqual(ids(moveBy(apps, 'a.desktop', 1)), ['b', 'a', 'c'].map(n => `${n}.desktop`));
    assert.equal(moveBy(apps, 'a.desktop', -1), apps);
    assert.equal(moveBy(apps, 'c.desktop', 1), apps);
});
