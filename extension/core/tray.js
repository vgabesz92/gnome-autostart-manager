// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

// Matching StatusNotifierItem registrations (tray icons) to launched apps.

// Registered items look like ":1.42/StatusNotifierItem" or "org.kde.StatusNotifierItem-1234-1".
export function itemBusName(item) {
    const slash = item.indexOf('/');
    return slash < 0 ? item : item.slice(0, slash);
}

// Unit names escape "-" inside the application ID (and other bytes) as \xNN;
// a plain "-" only separates the parts of the name.
function unescapeUnit(name) {
    return name.replace(/\\x([0-9a-fA-F]{2})/g, (_m, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
}

// The app unit of a process, from /proc/<pid>/cgroup, with its name still
// escaped. Every line is checked, so hybrid cgroup v1/v2 setups work too.
export function appUnitFromCgroup(cgroupText) {
    for (const line of cgroupText.split('\n')) {
        const units = line.split('/').filter(u => /^app-.+\.(scope|service)$/.test(u));
        if (units.length)
            return units[units.length - 1];
    }
    return null;
}

// The application ID in a unit named after the systemd XDG scheme:
// app[-<launcher>]-<id>-<random>.scope or app[-<launcher>]-<id>[@<random>].service.
export function appIdFromUnit(unit) {
    let body = unit.replace(/^app-/, '');
    if (body.endsWith('.scope'))
        body = body.slice(0, -'.scope'.length).replace(/-[^-]*$/, '');
    else
        body = body.slice(0, -'.service'.length).replace(/@.*$/, '');
    const parts = body.split('-');
    return unescapeUnit(parts[parts.length - 1]);
}

// 'match': the process runs in this app's unit; 'other': in another app's unit;
// 'unknown': not in an app unit at all (for example launched without a scope).
export function classifyCgroup(cgroupText, appId) {
    const unit = appUnitFromCgroup(cgroupText);
    if (!unit)
        return 'unknown';
    return appIdFromUnit(unit) === appId.replace(/\.desktop$/, '') ? 'match' : 'other';
}
