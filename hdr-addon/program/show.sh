#!/bin/bash
# Shows the installed glass in HDR: show.sh <process that started it> <Omarchy's run folder>
# Started by the screensaver omarchy-glass-hdr, which shows the normal glass if this ends without a picture.
# It turns into Quickshell rather than starting it, so there is one process to stop.
set -uo pipefail
exec 2>&1 </dev/null

program=$(dirname "$(realpath "$0")")
run=$2
source "$program/common.sh"

normal() { echo "GLASS_NORMAL $*"; exit 3; }

# Already orphaned before it could ask to be told.
(( PPID == $1 )) || exit 3
[[ -z ${OMARCHY_SCREENSAVER_LOOK:-} ]] || normal "this is only a look in a window"
# The folder's name is what Omarchy looks for when it stops a screensaver.
[[ $run =~ ^[^\ ]*/omarchy-screensaver-run\.[A-Za-z0-9]+$ && -d $run ]] || normal "unexpected run folder"
# Stopped while still getting ready: Omarchy may have removed its folder just before something was copied there.
trap 'kill $(jobs -p) 2>/dev/null; wait; rm -rf "$run"; exit 143' TERM

window=${OMARCHY_PATH:-/usr/share/omarchy}/default/screensavers.qml
grep -q 'scene/Screensaver.qml' "$window" && grep -q 'org.omarchy.screensaver' "$window" ||
  normal "Omarchy's screensaver window has changed"
! grep -q 'surfaceFormat.hdr' "$window" || normal "Omarchy can do HDR by itself now, so this add-on is no longer needed"

version=$(hyprland_version) && hyprland_supported "$version" || normal "Hyprland ${version:-?} has not been checked yet"

# The label goes on every window of the program, so every display has to be in HDR. Each goes with the value
# that looks like the white of its ordinary windows.
whites=$(hyprctl monitors -j | jq -c '
  map(select(.disabled != true))
  | if length > 0 and all(.[]; (.colorManagementPreset // "" | startswith("hdr")) and (.sdrMaxLuminance // 0) > 0)
    then map({(.name): (.sdrMaxLuminance / 80)}) | add else empty end') || normal "Hyprland did not say which displays are in HDR"
[[ -n $whites ]] || normal "not every display is in HDR"

[[ -f $glass/Screensaver.qml ]] || normal "the glass screensaver is not installed any more"
glass_ready || normal "the installed glass can't draw for HDR, update it"

if [[ ! -f $program/label.so || $(versions) != "$(cat "$program/versions.txt" 2>/dev/null)" ]]; then
  timeout 12 bash "$program/build.sh" "$program" >/dev/null &
  wait $! || normal "label.cpp does not compile"
fi
quickshell=$(type -P quickshell) || normal "Quickshell is missing"

# Omarchy's own window as it is, around scene.qml, around the glass.
# They are there already if a display changed size and this was started again.
mkdir -p "$run/hdr/scene/glass" &&
  cp "$window" "$run/hdr/shell.qml" &&
  cp "$program/scene.qml" "$run/hdr/scene/Screensaver.qml" &&
  cp -r --no-preserve=mode "$glass"/* "$run/hdr/scene/glass/" || normal "the glass could not be copied"
# The glass draws linear light into a layer. hdr10.glsl then puts that on the window as HDR10. It has that name so that
# Omarchy doesn't compile it each time it starts the glass without HDR, whose folder this add-on comes in.
effect='layer.effect: ShaderEffect { property variant source; blending: false; fragmentShader: "hdr10.frag.qsb" }'
drawn=$run/hdr/scene/glass
cp "$program/hdr10.glsl" "$drawn/hdr10.frag" &&
  sed -i -E "s/^( *)layer\\.enabled: root\\.detail < 1.*/\\1layer.enabled: true; $effect/" "$drawn/Screensaver.qml" &&
  grep -qF "$effect" "$drawn/Screensaver.qml" || normal "the glass can't be made to give HDR10"
if [[ -f $drawn/Originals.qml ]]; then
  sed -i -E "s/^( *)(layer\\.enabled: wall\\.layer\\.enabled.*)/\\1\\2\\n\\1$effect/" "$drawn/Originals.qml" &&
    grep -qF "$effect" "$drawn/Originals.qml" || normal "Prism and Sunrise can't be made to give HDR10"
fi
while IFS= read -r -d '' shader; do
  /usr/lib/qt6/bin/qsb --qt6 -o "$shader.qsb" "$shader" || normal "${shader##*/} does not compile"
done < <(find "$run/hdr/scene/glass" -type f \( -name '*.frag' -o -name '*.vert' \) -print0)

{ date '+time=%F %T'; echo "picture=hdr"; echo "reason="; } >"$program/last.txt" || true

# Without Quickshell's crash handler, which would start it again. The palette and branding are passed on as they came.
unset OMARCHY_SCREENSAVER_SETTINGS
export GLASS_HDR_WHITES=$whites QSG_RHI_BACKEND=vulkan QSG_RHI_HDR=hdr10
export QS_DISABLE_CRASH_HANDLER=1 QS_DISABLE_FILE_WATCHER=1
LD_PRELOAD=$program/label.so exec -a quickshell "$quickshell" -p "$run/hdr/shell.qml" --no-color
