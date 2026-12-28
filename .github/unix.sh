#!/usr/bin/env bash
set -euo pipefail
out="$PWD/packages/Treeborn-$PLATFORM"
mkdir packages
cd "src-tauri/target/$TARGET/release"

# Проверяем, что процесс переживает инициализацию окна в окружении раннера.
smoke() {
  "$@" &
  local pid=$!
  sleep 8
  kill -0 "$pid"
  kill "$pid"
  wait "$pid" || [[ $? == 143 ]]
}

if [[ "$RUNNER_OS" == macOS ]]; then
  app=bundle/macos/Treeborn.app
  binary=$(plutil -extract CFBundleExecutable raw "$app/Contents/Info.plist")
  lipo "$app/Contents/MacOS/$binary" -verify_arch x86_64 arm64
  smoke "$app/Contents/MacOS/$binary"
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
  export -f smoke
  xvfb-run -a bash -c "smoke '$RUNNER_TEMP/deb/usr/bin/treeborn'"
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
  WAYLAND_DISPLAY=wayland-ci GDK_BACKEND=wayland APPIMAGE_EXTRACT_AND_RUN=1 smoke "$out.AppImage"
fi
