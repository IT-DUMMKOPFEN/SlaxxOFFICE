#!/bin/sh
# Builds SlaxxOFFICE-<version>-Linux-x86_64.tar.gz from the deb staging tree.
# usage: packaging/linux/make-tarball.sh <version> <outdir>
set -e
VERSION="$1"; OUT="$2"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DATA="$(ls -d "$ROOT"/src-tauri/target/release/bundle/deb/SlaxxOFFICE_"$VERSION"_*/data/usr | head -1)"
NAME="SlaxxOFFICE-$VERSION-Linux-x86_64"
TMP="$(mktemp -d)"; D="$TMP/$NAME"
mkdir -p "$D"
cp -R "$DATA/bin" "$DATA/lib" "$DATA/share" "$D/"
cp "$ROOT/packaging/linux/install.sh" "$ROOT/packaging/linux/uninstall.sh" "$ROOT/packaging/linux/LIESMICH.txt" "$D/"
cp "$ROOT/LICENSE" "$D/LICENSE.txt" 2>/dev/null || true
ln -s bin/slaxxoffice "$D/slaxxoffice"
chmod 755 "$D/install.sh" "$D/uninstall.sh" "$D/bin/slaxxoffice"
mkdir -p "$OUT"
tar -C "$TMP" -czf "$OUT/$NAME.tar.gz" "$NAME"
rm -rf "$TMP"
echo "$OUT/$NAME.tar.gz"
