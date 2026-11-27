// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

import {test} from 'node:test';
import assert from 'node:assert/strict';

import {stripFieldCodes, splitArgs, quoteExecArg, buildExec} from '../extension/core/exec.js';

test('field codes are removed, %% is kept', () => {
    assert.equal(stripFieldCodes('/usr/bin/steam %U'), '/usr/bin/steam');
    assert.equal(stripFieldCodes('app --icon %i --file=%f "100%%"'), 'app --icon --file= "100%%"');
});

test('Flatpak markers are removed', () => {
    const exec = '/usr/bin/flatpak run --branch=stable --arch=x86_64 --command=discord com.discordapp.Discord @@u %U @@';
    assert.equal(stripFieldCodes(exec),
        '/usr/bin/flatpak run --branch=stable --arch=x86_64 --command=discord com.discordapp.Discord');
});

test('quoted parts of Exec stay intact', () => {
    assert.equal(stripFieldCodes('"/opt/My App/run" --x %F'), '"/opt/My App/run" --x');
});

test('splitArgs handles quotes and escapes', () => {
    assert.deepEqual(splitArgs('-silent'), ['-silent']);
    assert.deepEqual(splitArgs(`--a "b c" 'd e' f\\ g ""`), ['--a', 'b c', 'd e', 'f g', '']);
    assert.throws(() => splitArgs('"open'));
});

test('quoteExecArg follows the Desktop Entry rules', () => {
    assert.equal(quoteExecArg('--hidden'), '--hidden');
    assert.equal(quoteExecArg('a b'), '"a b"');
    assert.equal(quoteExecArg('$HOME'), '"\\$HOME"');
    assert.equal(quoteExecArg('50%'), '50%%');
    assert.equal(quoteExecArg(''), '""');
});

test('buildExec appends arguments after the stripped command', () => {
    assert.equal(buildExec('/usr/bin/steam %U', '-silent'), '/usr/bin/steam -silent');
    assert.equal(buildExec('flatpak run org.x.App @@u %U @@', '--title "Hi there"'),
        'flatpak run org.x.App --title "Hi there"');
    assert.equal(buildExec('app %u', ''), 'app');
});
