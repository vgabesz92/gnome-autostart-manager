# Autostart Manager

Fejlesztő: gavnir

GNOME Shell 50–51 kiegészítő: telepített alkalmazások automatikus indítása bejelentkezéskor,
sorrenddel, várólistával és késleltetéssel.

## Funkciók

- Indulási mód alkalmazásonként: ablakban, minimalizálva vagy háttérben (rendszertálcára).
  Háttér módban ismert alkalmazásoknál (Steam, Discord, Telegram, Signal, KeePassXC stb.) a
  megfelelő kapcsolót magától kitölti.
- Sorrend húzással vagy a Feljebb/Lejjebb gombokkal.
- Várólista: sorban vagy egyszerre, időközzel; megvárhatja az előző alkalmazás ablakát vagy
  tálcaikonját.
- Globális és alkalmazásonkénti késleltetés.
- A `~/.config/autostart` bejegyzéseit is mutatja, jelzi a kétszeres indulást, és át tudja venni őket.

A lista Shell-folyamatonként egyszer fut le; a kiegészítő ki-/bekapcsolása nem indítja újra.
Zárolt képernyő alatt is folytatódik, de ott nem jelenít meg semmit.

## Telepítés Archon

```bash
cd packaging/arch && makepkg -si
gnome-extensions enable autostart-manager@gavnir   # ki- és bejelentkezés után
```

## Fejlesztés

```bash
make check      # tesztek, lintek, séma
make install    # zip + gnome-extensions install
make devkit     # beágyazott Shell
make logs       # Shell-napló
make prefs      # beállítóablak
```

## Korlátok

- A háttérindításhoz az alkalmazásnak saját kapcsoló kell; enélkül a kiegészítő csak minimalizálni
  vagy bezárni tudja a megjelenő ablakot. Az ablakot csak akkor zárja be, ha már megjelent az
  alkalmazás tálcaikonja; addig, illetve tálcaikon nélkül a dockra minimalizálja.
- A tálcaikonra várás az AppIndicator kiegészítővel működik; nélküle csak az időközt tartja.
- A minimalizálás a megjelenés után történik, így az ablak egy pillanatra felvillanhat.

## Licenc

[MIT](LICENSE). A program szabadon használható, módosítható és továbbadható, ha a szerzői
megjelölés és a licenc szövege minden másolatban megmarad.
