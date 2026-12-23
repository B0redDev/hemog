#!/bin/sh
# Puts the engine in the plugin and packs dist/hemog-wordpress.zip. Run `npm run build` in js/ first.
set -e
cd "$(dirname "$0")"
rm -rf assets/engine && mkdir -p assets/engine/dist assets/engine/templates ../dist
cp ../js/core.js assets/engine/
cp ../js/dist/font.js ../js/dist/font-regular.js ../js/dist/hemog.wasm ../js/dist/Geist-OFL.txt assets/engine/dist/
cp ../js/templates/*.html assets/engine/templates/
out=$(mktemp -d)
mkdir "$out/hemog-social-cards"
cp -r hemog.php uninstall.php readme.txt assets "$out/hemog-social-cards/"
rm -f ../dist/hemog-wordpress.zip
(cd "$out" && python3 -m zipfile -c hemog.zip hemog-social-cards)
mv "$out/hemog.zip" ../dist/hemog-wordpress.zip
rm -rf "$out"
