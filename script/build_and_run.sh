#!/usr/bin/env bash
set -euo pipefail

if [[ ! -d "${TMPDIR:-/tmp}" || ! -w "${TMPDIR:-/tmp}" ]]; then
  export TMPDIR="$(/usr/bin/getconf DARWIN_USER_TEMP_DIR)"
fi

MODE="${1:-run}"
EXECUTABLE_NAME="AIPiekselDeepSeekHarnessPro"
BUNDLE_NAME="AIPieksel DeepSeek Harness Pro"
BUNDLE_ID="com.aipieksel.deepseek-harness-pro"
MIN_SYSTEM_VERSION="14.0"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
APP_BUNDLE="$DIST_DIR/$BUNDLE_NAME.app"
APP_CONTENTS="$APP_BUNDLE/Contents"
APP_MACOS="$APP_CONTENTS/MacOS"
APP_RESOURCES="$APP_CONTENTS/Resources"
APP_BINARY="$APP_MACOS/$EXECUTABLE_NAME"
INFO_PLIST="$APP_CONTENTS/Info.plist"

cd "$ROOT_DIR"

"$ROOT_DIR/plugins/aipieksel-dsh-pro/scripts/install.sh"
HARNESS_PRO_DATA="${HARNESS_PRO_DATA:-$ROOT_DIR/data}" "$ROOT_DIR/plugins/aipieksel-dsh-pro/scripts/bootstrap.sh" || true

BUILD_DIR="${DSH_BUILD_DIR:-$ROOT_DIR/.build}"
swift build --scratch-path "$BUILD_DIR" -j 2

pkill -x "$EXECUTABLE_NAME" >/dev/null 2>&1 || true
BUILD_BINARY="$(swift build --scratch-path "$BUILD_DIR" --show-bin-path)/$EXECUTABLE_NAME"

rm -rf "$APP_BUNDLE"
mkdir -p "$APP_MACOS" "$APP_RESOURCES"
cp "$BUILD_BINARY" "$APP_BINARY"
cp "$ROOT_DIR/Resources/AppIcon.icns" "$APP_RESOURCES/AppIcon.icns"
chmod +x "$APP_BINARY"

"$ROOT_DIR/script/install-launcher.sh"

cat >"$INFO_PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>$EXECUTABLE_NAME</string>
  <key>CFBundleIdentifier</key>
  <string>$BUNDLE_ID</string>
  <key>CFBundleName</key>
  <string>$BUNDLE_NAME</string>
  <key>CFBundleDisplayName</key>
  <string>$BUNDLE_NAME</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSMinimumSystemVersion</key>
  <string>$MIN_SYSTEM_VERSION</string>
  <key>NSRemovableVolumesUsageDescription</key>
  <string>Read project folders and launcher plugins on your external drives to start DeepSeek Harness.</string>
  <key>NSDocumentsFolderUsageDescription</key>
  <string>Read project folders you choose in Documents to start DeepSeek Harness.</string>
  <key>NSDownloadsFolderUsageDescription</key>
  <string>Read project folders you choose in Downloads to start DeepSeek Harness.</string>
  <key>NSPrincipalClass</key>
  <string>NSApplication</string>
</dict>
</plist>
PLIST

/usr/bin/plutil -lint "$INFO_PLIST"
/usr/bin/codesign --force --sign - --identifier "$BUNDLE_ID" "$APP_BUNDLE"
/usr/bin/codesign --verify --strict "$APP_BUNDLE"
/usr/bin/touch "$APP_BUNDLE"
/usr/bin/touch "$APP_CONTENTS"

INSTALL_DIR="${DSH_INSTALL_DIR:-/Applications}"
mkdir -p "$INSTALL_DIR"
INSTALLED_APP="$INSTALL_DIR/$BUNDLE_NAME.app"
if [[ -e "$INSTALLED_APP" ]]; then
  installed_id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$INSTALLED_APP/Contents/Info.plist")
  [[ "$installed_id" == "$BUNDLE_ID" ]] || { echo "Different app already installed: $INSTALLED_APP" >&2; exit 1; }
fi
/usr/bin/ditto "$APP_BUNDLE" "$INSTALLED_APP"
/usr/bin/touch "$INSTALLED_APP"

open_app() {
  /usr/bin/open "$INSTALLED_APP"
}

case "$MODE" in
  run)
    open_app
    ;;
  --debug|debug)
    lldb -- "$APP_BINARY"
    ;;
  --logs|logs)
    open_app
    /usr/bin/log stream --info --style compact --predicate "process == \"$EXECUTABLE_NAME\""
    ;;
  --telemetry|telemetry)
    open_app
    /usr/bin/log stream --info --style compact --predicate "subsystem == \"$BUNDLE_ID\""
    ;;
  --verify|verify)
    open_app
    sleep 2
    pgrep -x "$EXECUTABLE_NAME" >/dev/null
    ;;
  *)
    echo "usage: $0 [run|--debug|--logs|--telemetry|--verify]" >&2
    exit 2
    ;;
esac
