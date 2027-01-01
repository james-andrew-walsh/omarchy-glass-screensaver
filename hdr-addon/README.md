# HDR add-on (experimental)

Everyone installs the same glass screensaver. This is an optional extra on top of it, for displays in HDR: it shows the
glass you already have with highlights up to 8 times as bright as white. Without it, the screensaver works as before.

It is needed because Omarchy and Quickshell, the program that draws its screensavers, can't show HDR by themselves yet.

There is no second copy of the glass to keep up to date. Omarchy's list of screensavers does get a second name,
**omarchy-glass-hdr**, which stands for your glass with HDR on. The add-on is for your user only, and changes none of
Omarchy's files and no display settings.

## What you need

- The glass screensaver, installed and up to date (`omarchy screensaver update`).
- Every connected display in HDR mode. This doesn't switch it on. The easy way is the HDR switch in the
  [settings panel](https://github.com/james-andrew-walsh/omarchy-glass-settings). By hand, it is `cm = "hdr"` and
  `bitdepth = 10` on the display's line in `~/.config/hypr/monitors.lua`. Some monitors also need HDR switched on in their own menu.
- Hyprland 0.57.2. Others may show HDR at a different brightness, so each has to be checked before it is allowed here.
- `g++` and the Qt and Wayland headers, for a small helper that is compiled on your machine.

## Install

As your normal user, without sudo:

    ~/.config/omarchy/screensavers/glass/hdr-addon/install.sh

It checks for all of the above first. If something is missing it says what, and installs nothing. If the glass is your
screensaver, HDR is then turned on and Omarchy shows it right away. If you use another screensaver, that stays, and
this turns the glass on with HDR:

    omarchy screensaver set omarchy-glass-hdr

To turn HDR off and keep the add-on:

    omarchy screensaver set glass

## Remove

    ~/.local/bin/glass-hdr-remove

If HDR is on, this goes back to the glass without it, which Omarchy shows right away. Your screensaver stays
installed. Then it deletes these folders. Only the small remove command itself stays.

- `~/.config/omarchy/screensavers/omarchy-glass-hdr`
- `~/.local/share/glass-hdr`

## What has been tested

On one machine only: an AMD Radeon 840M, which is integrated graphics, with one Samsung ultrawide and Hyprland 0.57.2. The
monitor got true HDR10. At 5120x1440 it runs at 58 to 59 frames a second, with the glass drawn at half the resolution and
stretched. Now and then a single frame stayed up for about a fifth of a second.

Installing, removing, turning it off and on, closing it, crashes and every reason below for showing the glass without HDR
were tried there too.

- **NVIDIA and Intel graphics:** untested.
- **Several displays, all in HDR:** tried without real monitors only.
- **HDR and normal displays together:** not supported. You get the glass without HDR.
- **Without working Vulkan:** the screen stays black for 20 seconds before the glass comes, without HDR.

## When it can't do HDR

You get the normal glass instead, in normal color. `~/.local/share/glass-hdr/last.txt` says what was shown last:

    time=2027-01-01 20:15:00
    picture=normal
    reason=not every display is in HDR

`picture` is `hdr` or `normal`, and `reason` is empty for `hdr`.

## Updates

- **The glass:** it always shows the installed glass, so updates to that count here too. After an update to the add-on itself, run
  `install.sh` again.
- **Qt or Wayland:** the helper is compiled again the next time the screensaver starts, which then takes a few seconds
  longer. If that fails, you get the normal glass.
- **Hyprland:** a version that isn't on the list gives you the normal glass until it has been checked.
- **Omarchy:** once its own screensaver window can do HDR, this steps aside and `last.txt` says so. Remove it then.

## How it works

1. Omarchy starts omarchy-glass-hdr as it does any screensaver. It is black, and starts `show.sh`.
2. `show.sh` checks everything above, then turns into a second copy of your installed Quickshell with the
   helper, `label.so`, loaded into it. That shows the glass on top, in Omarchy's own screensaver window.
3. The helper labels the window as HDR. It also checks that label before the first picture, and ends the program
   if it is missing, since the glass would look blown out.
4. A key, the mouse, the lock screen or a crash should end both programs: when either goes, so does the other.

## License

MIT, see `LICENSE`. The effects come from ttfx and TerminalTextEffects: see `NOTICE.txt` in the glass screensaver.
