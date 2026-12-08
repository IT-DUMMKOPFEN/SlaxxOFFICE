#!/bin/sh
# SlaxxOFFICE entfernen / remove   (./uninstall.sh  oder  sudo ./uninstall.sh --system)
if [ "$1" = "--system" ]; then PREFIX=/usr/local; else PREFIX="$HOME/.local"; fi
rm -f  "$PREFIX/bin/slaxxoffice" "$PREFIX/share/applications/SlaxxOFFICE.desktop"
rm -rf "$PREFIX/lib/SlaxxOFFICE"
rm -f  "$PREFIX"/share/icons/hicolor/*/apps/slaxxoffice.png
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q "$PREFIX/share/applications" || true
echo "SlaxxOFFICE wurde entfernt / removed. Einstellungen bleiben in ~/.config und ~/.local/share/de.itdummkopfen.slaxxoffice."
