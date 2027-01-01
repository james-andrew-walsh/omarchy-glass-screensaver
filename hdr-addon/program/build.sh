#!/bin/bash
# Compiles label.so in the folder given, and notes what it was compiled against.
set -euo pipefail

cd "$1"
source ./common.sh

new=$(mktemp -d "$PWD/.build.XXXXXX")
trap 'rm -rf "$new"' EXIT
read -ra flags <<<"$(pkg-config --cflags --libs Qt6Gui wayland-client)"
g++ -std=c++17 -O2 -shared -fPIC -o "$new/label.so" label.cpp "${flags[@]}" -ldl
versions >"$new/versions.txt"
mv "$new/label.so" "$new/versions.txt" .
