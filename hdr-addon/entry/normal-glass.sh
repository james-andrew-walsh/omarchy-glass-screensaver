#!/bin/bash
# Copies the installed glass to the folder given and compiles its shaders there.
# Usage: normal-glass.sh <folder> <why it isn't in HDR>
set -euo pipefail
exec >/dev/null 2>&1

glass=$HOME/.config/omarchy/screensavers/glass
last=$HOME/.local/share/glass-hdr/last.txt
to=$1

if [[ -d ${last%/*} && -z ${OMARCHY_SCREENSAVER_LOOK:-} ]]; then
  { date '+time=%F %T'; echo "picture=normal"; echo "reason=$2"; } >"$last" || true
fi

[[ -f $glass/Screensaver.qml && $to == */omarchy-screensaver-run.*/scene/normal ]]
# Stopped meanwhile: Omarchy may have removed its folder just before something was copied there.
# A failed step can end this before the signal is acted on, so it is the end that is watched.
stopped=false
trap 'stopped=true; exit 143' TERM
trap 'if $stopped || ! kill -0 "$PPID"; then rm -rf "${to%/scene/normal}"; fi' EXIT
mkdir -p "$to"
cp -r --no-preserve=mode "$glass"/* "$to/"
while IFS= read -r -d '' shader; do
  /usr/lib/qt6/bin/qsb --qt6 -o "$shader.qsb" "$shader"
done < <(find "$to" -type f \( -name '*.frag' -o -name '*.vert' \) -print0)
