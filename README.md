# Omarchy glass screensaver

Omarchy's screensaver effects, drawn as lit glass tiles on an old picture tube.

Live glass, not a video: it is traced on the graphics card in your theme's colors, and it plays all 37 effects of Omarchy's own screensaver, and two of our own, Prism and Sunrise. It needs the screensaver support in Omarchy 4.7, which is on its development version until then. [DESIGN.md](DESIGN.md) says how it works.

## Installing

On Omarchy 4.7, or its development version until then:

```
omarchy screensaver install https://github.com/james-andrew-walsh/omarchy-glass-screensaver
```

It shows right away and is your screensaver from then on. Any key closes it. To switch between screensavers, press Super + Space and choose Appearance > Screensaver, where this one is called glass.

`omarchy screensaver update` brings it up to date, and `omarchy screensaver remove glass` removes it and brings Omarchy's own back. Only the small settings file below stays.

## Quality

The first time it runs, it writes `~/.config/omarchy-glass.conf`. Set `quality=` there to `low`, `medium` or `high`. Low is the lightest; high adds the film's softer focus and takes up to about three times the drawing of medium. It draws at the display's own refresh rate, and lowers its resolution by itself if it can't keep 60 frames a second. The change shows the next time the screensaver starts.

`extras=off` in the same file leaves out Prism and Sunrise, the two effects of our own.

## Sound

Off unless you ask for it: add `sound=on` to the same file. It is quiet air that moves with the camera, small puffs where light lands and as the tiles turn over, and a breath of glass when the logo is whole. It plays on one display.

## HDR (experimental)

If your display is in HDR, an optional add-on lets the glass shine up to 8 times brighter than white. Everyone installs the same screensaver; the add-on goes on top of it:

```
omarchy screensaver update
~/.config/omarchy/screensavers/glass/hdr-addon/install.sh
```

`omarchy screensaver set glass` turns HDR off, `omarchy screensaver set omarchy-glass-hdr` turns it on again, and `~/.local/bin/glass-hdr-remove` removes the add-on. Every connected display has to be in HDR, it needs Hyprland 0.57.2, and it is untested on NVIDIA and Intel graphics. If it can't show HDR, you get the glass as before. [Its README](hdr-addon/README.md) has the rest.

## What is here

| Path | What it is |
|---|---|
| `Screensaver.qml`, `play.js` | The screensaver: what Omarchy runs, and what plays when. |
| `glass.frag`, `near.frag` | The shaders: the glass, and the light its tiles throw on each other. |
| `Originals.qml`, `originals.frag`, `originals/` | Prism and Sunrise, the two effects of our own. |
| `hdr-addon/` | The optional HDR add-on. The screensaver itself doesn't use it. |
| `effects/` | Recordings of the effects, made by `node tools/record/record.mjs`. |
| `sound.mjs`, `Sound.qml`, `sound/` | The sound: what is heard and when, the part that plays it in the screensaver, and the files that part plays. |
| `web/` | The same glass in a browser, with a theme switcher. Serve the repo's root and open `/web/`, or run `node tools/web/build.mjs` for one page that opens from disk. |
| `tools/film/` | The program that drew the 45 second demo film. It set the look, and is too slow to be a screensaver. |
| `tools/ttfx/` | The text effects engine, built to WebAssembly, and the source that builds it. |
| `tools/record/` | The recorder, and the test that one recording can take any theme's colors. |
| `tools/sound/` | Finds the moments to puff at in the recordings, makes the files in `sound/`, and plays it all into a WAV to listen to. |
| `tools/measure/` | Logs real frame rates, effect by effect, on an Omarchy machine. |

## Credits

The effects are [TerminalTextEffects](https://github.com/ChrisBuilds/terminaltexteffects) by ChrisBuilds, in [ttfx](https://github.com/omacom/ttfx), the Rust port. The logo and themes are [Omarchy](https://github.com/omacom/omarchy)'s. The glass follows [Organon](https://github.com/organonart/organon). Full notices are in [NOTICE.txt](NOTICE.txt).

This repo's own code is under the [MIT license](LICENSE).

This is an unofficial project, not made or endorsed by Omarchy.
