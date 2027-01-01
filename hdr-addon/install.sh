#!/bin/bash
# Adds HDR to the installed glass screensaver, for this user (experimental). Run it again to update it. It needs no
# sudo, installs no packages and changes no display settings. If the glass is the screensaver, it turns HDR on.
set -euo pipefail

here=$(dirname "$(realpath "$0")")
name=omarchy-glass-hdr
entry=$HOME/.config/omarchy/screensavers/$name
program=$HOME/.local/share/glass-hdr
remove=$HOME/.local/bin/glass-hdr-remove
source "$here/program/common.sh"

(( EUID != 0 )) || { echo "Run this as yourself, without sudo." >&2; exit 1; }

missing=()
need() { command -v "$1" >/dev/null || missing+=("$1, from the package $2"); }
need quickshell quickshell
need hyprctl hyprland
need jq jq
need setpriv util-linux
need g++ gcc
need pkg-config pkgconf
[[ -x /usr/lib/qt6/bin/qsb ]] || missing+=("Qt's shader compiler, from the package qt6-shadertools")
if command -v pkg-config >/dev/null; then
  pkg-config --exists Qt6Gui || missing+=("the Qt headers, from the package qt6-base")
  pkg-config --exists wayland-client || missing+=("the Wayland headers, from the package wayland")
fi
if [[ ! -f $glass/Screensaver.qml ]]; then
  missing+=("the glass screensaver, which this adds HDR to. Install it first: omarchy screensaver install https://github.com/james-andrew-walsh/omarchy-glass-screensaver")
elif ! glass_ready; then
  missing+=("a newer glass screensaver. Update it with: omarchy screensaver update")
fi
if command -v hyprctl >/dev/null && command -v jq >/dev/null; then
  version=$(hyprland_version 2>/dev/null) || version=""
  if [[ -z $version ]]; then
    missing+=("a running Hyprland. Start this from a terminal on the desktop")
  elif ! hyprland_supported "$version"; then
    missing+=("a Hyprland this was checked with: $supported_hyprlands. This is $version, which may show HDR at another brightness")
  fi
fi
if (( ${#missing[@]} > 0 )); then
  echo "Nothing was installed. This is missing:" >&2
  printf '  - %s\n' "${missing[@]}" >&2
  exit 1
fi

for folder in "$entry" "$program"; do
  [[ -e $folder || -L $folder ]] || continue
  if [[ -L $folder || ! -f $folder/made-by-glass-hdr ]]; then
    echo "Nothing was installed: $folder is already there and isn't this add-on's." >&2
    exit 1
  fi
done
if [[ -e $remove || -L $remove ]] && ! grep -qs 'Removes the HDR add-on' "$remove"; then
  echo "Nothing was installed: $remove is already there and isn't this add-on's." >&2
  exit 1
fi

mkdir -p "${entry%/*}" "${program%/*}" "${remove%/*}"
new=$(mktemp -d "${program%/*}/.glass-hdr.XXXXXX")
trap 'rm -rf "$new"' EXIT

# Everything is made beside its place, so a failure leaves what was there.
cp -r "$here/program" "$new/program"
cp -r "$here/entry" "$new/entry"
cp "$here/README.md" "$here/LICENSE" "$new/program/"
if ! bash "$new/program/build.sh" "$new/program"; then
  echo "Nothing was installed: label.cpp did not compile. The messages above say why." >&2
  exit 1
fi

# The program goes first: the entry without it would only show the normal glass.
[[ ! -d $program ]] || mv "$program" "$new/old-program"
mv "$new/program" "$program"
[[ ! -d $entry ]] || mv "$entry" "$new/old-entry"
mv "$new/entry" "$entry"
install -m 755 "$here/glass-hdr-remove" "$remove"

echo "The HDR add-on is installed. Your glass screensaver is unchanged."
export OMARCHY_PATH=${OMARCHY_PATH:-/usr/share/omarchy}
export PATH=$PATH:$OMARCHY_PATH/bin
current=$(omarchy-screensaver-current 2>/dev/null) || current=""
if [[ $current == "$name" ]]; then
  echo "HDR was on already, and stays on."
elif [[ $current == glass ]] && omarchy-screensaver-set "$name"; then
  echo "HDR is on whenever every display is in HDR mode. Omarchy shows the glass now: press a key to close it."
else
  echo "Turn HDR on with:     omarchy screensaver set $name"
fi
echo "Turn HDR off with:    omarchy screensaver set glass"
echo "Remove the add-on:    ~/.local/bin/glass-hdr-remove"
