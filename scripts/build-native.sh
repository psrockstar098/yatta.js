#!/usr/bin/env bash
# Build Yatta native binaries. Developers/CI only — users never run this.
# Zig cross-compiles every platform from one machine. -lc is required:
# without libc, std.Thread.spawn in a shared library has no TLS area
# descriptor (no main-thread init) and panics; with libc it uses
# pthreads. Drak helper is
# built when the drak compiler is available (linux-x64 today).
set -euo pipefail
cd "$(dirname "$0")/.."
ZIG="${ZIG:-zig}"
build_zig() { # target dir file
  mkdir -p "native/prebuilt/$2"
  "$ZIG" build-lib native/zig/yatta_native.zig -dynamic -O ReleaseFast -fstrip -lc \
    -target "$1" --name yatta_native -femit-bin="native/prebuilt/$2/$3"
  rm -f "native/prebuilt/$2/yatta_native.lib"
  echo "built native/prebuilt/$2/$3"
}
build_zig x86_64-linux-gnu    linux-x64    libyatta_native.so
build_zig aarch64-linux-gnu   linux-arm64  libyatta_native.so
build_zig aarch64-macos       darwin-arm64 libyatta_native.dylib
build_zig x86_64-macos        darwin-x64   libyatta_native.dylib
build_zig x86_64-windows-gnu  windows-x64  yatta_native.dll
if command -v drak >/dev/null 2>&1; then
  drak native/drak/yatta_drak.drk -o native/prebuilt/linux-x64/yatta_drak
  echo "built native/prebuilt/linux-x64/yatta_drak (Drak)"
else
  echo "drak compiler not found — skipping Drak helper (JS/Zig twins cover it)"
fi
