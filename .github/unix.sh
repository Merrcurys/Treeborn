#!/usr/bin/env bash
set -euo pipefail
out="$PWD/packages/Treeborn-$PLATFORM"
smoke="$PWD/.github/smoke.sh"
mkdir packages
cd "src-tauri/target/$TARGET/release"

if [[ "$RUNNER_OS" == macOS ]]; then
  app=bundle/macos/Treeborn.app
  binary=$(plutil -extract CFBundleExecutable raw "$app/Contents/Info.plist")
  lipo "$app/Contents/MacOS/$binary" -verify_arch x86_64 arm64
  bash "$smoke" "$app/Contents/MacOS/$binary"
  cp bundle/dmg/*.dmg "$out.dmg"
  hdiutil verify "$out.dmg"
  tar -czf "$out.app.tar.gz" -C bundle/macos Treeborn.app
  tar -tzf "$out.app.tar.gz" >/dev/null
else
  cp bundle/deb/*.deb "$out.deb"
  cp bundle/appimage/*.AppImage "$out.AppImage"
  test "$(dpkg-deb -f "$out.deb" Architecture)" = "$(dpkg --print-architecture)"
  dpkg-deb -x "$out.deb" "$RUNNER_TEMP/deb"
  export WEBKIT_DISABLE_DMABUF_RENDERER=1
  xvfb-run -a bash "$smoke" "$RUNNER_TEMP/deb/usr/bin/treeborn"
  export XDG_RUNTIME_DIR="$RUNNER_TEMP/wayland"
  mkdir -m 700 "$XDG_RUNTIME_DIR"
  weston --backend=headless-backend.so --socket=wayland-ci --idle-time=0 &
  compositor=$!
  trap 'kill "$compositor" || true' EXIT
  for _ in {1..30}; do
    [[ -S "$XDG_RUNTIME_DIR/wayland-ci" ]] && break
    sleep 1
  done
  test -S "$XDG_RUNTIME_DIR/wayland-ci"
  WAYLAND_DISPLAY=wayland-ci GDK_BACKEND=wayland APPIMAGE_EXTRACT_AND_RUN=1 bash "$smoke" "$out.AppImage"
fi
