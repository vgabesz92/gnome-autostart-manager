// SPDX-FileCopyrightText: 2026 gavnir
// SPDX-License-Identifier: MIT

// Command line switches that make well-known apps start hidden or in the tray.
// Keys are desktop file IDs (native and Flatpak).

const BACKGROUND_ARGS = new Map([
    ['steam.desktop', '-silent'],
    ['com.valvesoftware.Steam.desktop', '-silent'],
    ['discord.desktop', '--start-minimized'],
    ['com.discordapp.Discord.desktop', '--start-minimized'],
    ['vesktop.desktop', '--start-minimized'],
    ['dev.vencord.Vesktop.desktop', '--start-minimized'],
    ['org.telegram.desktop.desktop', '-startintray'],
    ['signal-desktop.desktop', '--start-in-tray'],
    ['org.signal.Signal.desktop', '--start-in-tray'],
    ['element-desktop.desktop', '--hidden'],
    ['im.riot.Riot.desktop', '--hidden'],
    ['com.nextcloud.desktopclient.nextcloud.desktop', '--background'],
    ['solaar.desktop', '--window=hide'],
    ['io.github.pwr_solaar.solaar.desktop', '--window=hide'],
    ['org.keepassxc.KeePassXC.desktop', '--minimized'],
    ['org.openrgb.OpenRGB.desktop', '--startminimized'],
    ['transmission-gtk.desktop', '--minimized'],
    ['com.transmissionbt.Transmission.desktop', '--minimized'],
    ['org.corectrl.CoreCtrl.desktop', '--minimize-systray'],
    ['org.corectrl.corectrl.desktop', '--minimize-systray'],
    // EasyEffects 8.x; the older GTK 7.x used --gapplication-service.
    ['com.github.wwmm.easyeffects.desktop', '--hide-window'],
    // Config keys can be overridden as --key=value on the command line. Newer
    // versions call it window.minimized but still accept the old key.
    ['teams-for-linux.desktop', '--minimized=true'],
    ['com.github.IsmaelMartinez.teams_for_linux.desktop', '--minimized=true'],
]);

export function suggestBackgroundArgs(id) {
    return BACKGROUND_ARGS.get(id) ?? '';
}
