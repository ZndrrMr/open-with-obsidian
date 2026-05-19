#!/usr/bin/env bash
# Builds OpenWithObsidian.app from the Swift Package + AppResources/.
# Output: wrapper/build/OpenWithObsidian.app
set -euo pipefail

cd "$(dirname "$0")"

CONFIG="${1:-release}"
BUILD_DIR="build"
APP="$BUILD_DIR/OpenWithObsidian.app"
TEMPLATE_SRC="../scratch-vault-template"

if [ ! -d "$TEMPLATE_SRC" ]; then
    echo "ERROR: scratch-vault-template not found at $TEMPLATE_SRC" >&2
    exit 1
fi

echo "==> swift build ($CONFIG)"
if [ "$CONFIG" = "release" ]; then
    swift build -c release
    BIN_PATH="$(swift build -c release --show-bin-path)/OpenWithObsidian"
else
    swift build
    BIN_PATH="$(swift build --show-bin-path)/OpenWithObsidian"
fi

if [ ! -f "$BIN_PATH" ]; then
    echo "ERROR: built binary not found at $BIN_PATH" >&2
    exit 1
fi

echo "==> assembling $APP"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
mkdir -p "$APP/Contents/Resources"

cp "$BIN_PATH" "$APP/Contents/MacOS/OpenWithObsidian"
cp AppResources/Info.plist "$APP/Contents/Info.plist"

# Bundle the scratch-vault template as an embedded Resource. We strip a
# couple of node_modules-style irrelevancies that might sneak in if the
# user has been hacking on the plugin.
cp -R "$TEMPLATE_SRC" "$APP/Contents/Resources/scratch-vault-template"
find "$APP/Contents/Resources/scratch-vault-template" \
    \( -name 'node_modules' -o -name '.DS_Store' \) -prune -exec rm -rf {} +

# Ad-hoc code signature is required for Launch Services to pick up the
# bundle's UTI declarations on modern macOS.
echo "==> codesign (ad-hoc)"
codesign --force --sign - \
    --entitlements AppResources/OpenWithObsidian.entitlements \
    --options runtime \
    "$APP" 2>&1 | sed 's/^/    /' || {
    echo "WARN: codesign failed; the app may not register as a file handler." >&2
    echo "      Try: codesign --force --sign - $APP" >&2
}

echo
echo "Built: $APP"
echo
echo "Next steps:"
echo "  1. cp -R $APP /Applications/"
echo "  2. In Finder, right-click any .md file -> Get Info -> Open with -> Other..."
echo "     Pick OpenWithObsidian in /Applications, then click Change All..."
echo "  3. Double-click any .md file to test."
