UUID    := autostart-manager@gavnir
SCHEMA  := org.gnome.shell.extensions.autostart-manager
BUILD   := build
ZIP     := $(BUILD)/$(UUID).shell-extension.zip
JS      := $(shell find extension -name '*.js')
# Subdirectories of extension/ packed next to extension.js and prefs.js.
SUBDIRS := $(filter-out schemas,$(notdir $(patsubst %/,%,$(wildcard extension/*/))))

.PHONY: all check test test-gjs lint-imports lint-review schema syntax pack install devkit logs prefs pot clean

all: check

check: test test-gjs lint-imports lint-review schema syntax
	@echo "check: OK"

test:
	@node --test tests/*.test.mjs

# GLib/Gio parts of the Shell code (waits, desktop entry, session marker, tray); skipped without gjs.
test-gjs:
	@if command -v gjs >/dev/null; then \
		XDG_RUNTIME_DIR=$$(mktemp -d) gjs -m tests/gjs/runtime.js && \
		dbus-run-session -- gjs -m tests/gjs/tray.js 2>/dev/null; \
	else echo "gjs nincs telepítve, test-gjs kihagyva"; fi

lint-imports:
	@! grep -rnE "gi://(St|Meta|Clutter|Shell|Mtk|Cogl)|ui/main\.js" extension/prefs.js extension/prefs || (echo "Shell-modul a prefsben" && false)
	@! grep -rnE "gi://(Gtk|Adw|Gdk)" extension/extension.js extension/shell || (echo "Gtk a Shellben" && false)
	@! grep -rnE "gi://" extension/core || (echo "GI-import a core-ban" && false)
	@! grep -rnE "gi://(St|Clutter|Gtk|Gdk|Adw|Meta|Shell)" extension/common || (echo "UI-import a common-ban" && false)
	@! grep -rnE "vertical:\s*true|add_actor\(|Clutter\.Color\b|Meta\.Rectangle|ClickAction|get_maximized\(|Gio\.DesktopAppInfo" extension || (echo "elavult API" && false)

lint-review:
	@! grep -rnE "\?\.\(" extension || (echo "?.() hívás" && false)
	@! grep -rnE "this\._(destroyed|isEnabled|enabled)\b" extension || (echo "életciklus-jelző" && false)
	@! grep -rnE "catch\s*(\(\w+\))?\s*\{\s*\}" extension || (echo "üres catch" && false)
	@! grep -rnE "dim-label|ByteArray|imports\.lang|Mainloop" extension || (echo "elavult osztály/modul" && false)
	@! LC_ALL=C.UTF-8 grep -rnP "[\x{2600}-\x{27BF}\x{1F300}-\x{1FAFF}]" extension || (echo "emoji a kódban" && false)
	@! LC_ALL=C.UTF-8 grep -rnP "[\x{2014}\x{2026}\x{2190}-\x{21FF}]" extension tests || (echo "em dash, ellipszis vagy nyíl a kódban" && false)
	@awk 'length > 200 {print FILENAME":"FNR; bad=1} END {exit bad}' $(JS) || (echo "200+ karakteres sor" && false)

schema:
	@mkdir -p $(BUILD)/schema-check
	@glib-compile-schemas --strict --targetdir=$(BUILD)/schema-check extension/schemas

syntax:
	@for f in $(JS); do node --check $$f || exit 1; done

pack: check
	@mkdir -p $(BUILD)
	@gnome-extensions pack extension --force --out-dir=$(BUILD) \
		$(foreach d,$(SUBDIRS),--extra-source=$(d)) --extra-source=../LICENSE \
		--schema=schemas/$(SCHEMA).gschema.xml
	@echo "$(ZIP)"

install: pack
	gnome-extensions install --force $(ZIP)

devkit: install
	dbus-run-session gnome-shell --devkit --wayland

logs:
	journalctl -f -o cat /usr/bin/gnome-shell

prefs:
	gnome-extensions prefs $(UUID)

pot:
	@mkdir -p po
	xgettext --from-code=UTF-8 --language=JavaScript --keyword=_ --keyword=ngettext:1,2 \
		--output=po/$(UUID).pot $(JS)

clean:
	rm -rf $(BUILD)
