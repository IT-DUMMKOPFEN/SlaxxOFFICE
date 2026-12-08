#!/bin/sh
# SlaxxOFFICE – Installation ohne Paketverwaltung / installation without a package manager
#   ./install.sh            -> für den aktuellen Benutzer nach ~/.local (kein sudo nötig)
#   sudo ./install.sh --system  -> für alle Benutzer nach /usr/local
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ "$1" = "--system" ]; then PREFIX=/usr/local; else PREFIX="$HOME/.local"; fi

mkdir -p "$PREFIX/bin" "$PREFIX/lib" "$PREFIX/share/applications"
rm -rf "$PREFIX/lib/SlaxxOFFICE"
cp -R "$HERE/lib/SlaxxOFFICE" "$PREFIX/lib/SlaxxOFFICE"
install -m 755 "$HERE/bin/slaxxoffice" "$PREFIX/bin/slaxxoffice"
for d in "$HERE"/share/icons/hicolor/*/apps; do
  size="$(basename "$(dirname "$d")" | sed "s/@2$//")"
  mkdir -p "$PREFIX/share/icons/hicolor/$size/apps"
  cp "$d"/slaxxoffice.png "$PREFIX/share/icons/hicolor/$size/apps/"
done
sed "s|^Exec=.*|Exec=$PREFIX/bin/slaxxoffice %F|" "$HERE/share/applications/SlaxxOFFICE.desktop" \
  > "$PREFIX/share/applications/SlaxxOFFICE.desktop"
grep -q '^MimeType=' "$PREFIX/share/applications/SlaxxOFFICE.desktop" || \
  echo 'MimeType=text/plain;text/markdown;application/vnd.openxmlformats-officedocument.wordprocessingml.document;application/vnd.oasis.opendocument.text;application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;application/vnd.oasis.opendocument.spreadsheet;text/csv;application/vnd.openxmlformats-officedocument.presentationml.presentation;application/vnd.oasis.opendocument.presentation;' \
  >> "$PREFIX/share/applications/SlaxxOFFICE.desktop"
chmod 644 "$PREFIX/share/applications/SlaxxOFFICE.desktop"

command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q "$PREFIX/share/applications" || true
command -v gtk-update-icon-cache  >/dev/null 2>&1 && gtk-update-icon-cache -q -t "$PREFIX/share/icons/hicolor" || true

echo "SlaxxOFFICE wurde nach $PREFIX installiert und steht jetzt im Startmenü (Büro)."
echo "SlaxxOFFICE was installed to $PREFIX and is now in the application menu (Office)."
if ! ldconfig -p 2>/dev/null | grep -q libwebkit2gtk-4.1; then
  echo
  echo "Hinweis: libwebkit2gtk-4.1 fehlt / missing:  sudo apt install libwebkit2gtk-4.1-0"
fi
