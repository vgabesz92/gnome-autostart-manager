// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

// GLib.KeyFile.has_key() is not introspectable, so look at the key list.
export function hasKey(keyFile, group, key) {
    if (!keyFile.has_group(group))
        return false;
    const [keys] = keyFile.get_keys(group);
    return keys.includes(key);
}

export function getBoolean(keyFile, group, key, fallback) {
    return hasKey(keyFile, group, key) ? keyFile.get_boolean(group, key) : fallback;
}
