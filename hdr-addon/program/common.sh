# Shared by the scripts beside it and by install.sh.

glass=$HOME/.config/omarchy/screensavers/glass

# What label.so is compiled against. It is compiled again when this changes.
versions() {
  echo "Qt $(pkg-config --modversion Qt6Gui) Wayland $(pkg-config --modversion wayland-client)"
}

# Hyprland shows HDR10 light at the brightness it asks for in the versions listed here, and puts ordinary white at
# sdrMaxLuminance. Newer source scales both, so others may come out too bright or too dark. Add one only once that
# has been checked.
supported_hyprlands="0.57.2"

hyprland_version() { hyprctl version -j | jq -r .version; }
hyprland_supported() { [[ " $supported_hyprlands " == *" $1 "* ]]; }

# Whether the installed glass can draw for HDR.
glass_ready() {
  grep -qE '^\s*property bool hdr\b' "$glass/Screensaver.qml" 2>/dev/null &&
    grep -qE '^\s*property real white\b' "$glass/Screensaver.qml"
}
