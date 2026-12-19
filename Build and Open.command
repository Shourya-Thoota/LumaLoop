#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "This app must be built on a Mac."
  exit 1
fi
if ! xcrun --find swiftc >/dev/null 2>&1; then
  echo "Apple's Command Line Tools are required. macOS may offer to install them now."
  xcode-select --install || true
  echo "After installation finishes, open this file again."
  exit 1
fi
APP="$HOME/Applications/Live Wallpaper.app"
mkdir -p "$APP/Contents/MacOS"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>LiveWallpaper</string>
<key>CFBundleIdentifier</key><string>com.vibhavgpt.local.livewallpaper</string>
<key>CFBundleName</key><string>Live Wallpaper</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSUIElement</key><true/>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
echo "Building Live Wallpaper. This can take a moment..."
xcrun swiftc LiveWallpaper.swift -o "$APP/Contents/MacOS/LiveWallpaper" -framework AppKit -framework AVFoundation -framework QuartzCore
echo "Opening $APP"
open "$APP"
