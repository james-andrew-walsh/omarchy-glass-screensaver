# Design

Omarchy's screensaver effects, drawn as lit glass tiles. This is how it works and why it is built this way.

## The format

It is an Omarchy screensaver in the format that arrives with Omarchy 4.7 ([the format](https://github.com/omacom/omarchy/blob/quattro/docs/screensavers.md), [the pull request](https://github.com/omacom/omarchy/pull/20822)): a git repo with `Screensaver.qml` at its root, plain Qt Quick and shaders. No program of its own can run. Omarchy gives it the size and the theme's colors, and looks after idle start, every display, dismissal and the lock screen.

Omarchy has no place for a screensaver's settings, so this one keeps a small file, `~/.config/omarchy-glass.conf`, outside the installed folder. Updating does not touch it.

## The effects

[ttfx](https://github.com/omacom/ttfx) can't run inside the format, so its effects are **recorded**. The wall is 108 by 60 tiles. For each frame of an effect, 30 a second, the recording holds one pixel per tile: how much light it gives, with the afterglow in it. A second picture holds which way the light moves. The 37 effects come to 22 MB and play for 268 seconds.

**Any theme from one recording.** Each effect is recorded in pure red, green and blue in place of its gradient's three colors. The shader reads the three amounts and mixes the theme's own colors by them. What the three have in common is read as white. Characters with colors of their own, such as the laser's sparks, become the nearest mix. In three themes the finished logo came out within 8 of 255 of what ttfx draws.

**Against Omarchy's own screensaver.** It plays the same 37 effects, and Prism and Sunrise. Omarchy's picks at random each time; this plays them all in a random order, then again in another. Ten of the effects are the same on every run of ttfx, so their recordings are exact. The others start at random there, and here are one recording, seen with a different camera move and sometimes from the other side. A tile shows brightness, not a letter, so effects that change letters become flickering tiles.

**Known limit:** it always shows the Omarchy logo, even for someone who has set their own.

## The glass

It is not a video. `glass.frag` traces the glass live, so it is sharp at any size and follows the theme.

- Each pixel sends one ray, which tests one or two rounded blocks before it hits. Light is bent at the surface, folded at the sides and lit by a phosphor behind the tile.
- From far off a bevel is under two pixels wide, so medium and high take a second ray there. High also takes four where the glass is out of focus.
- `near.frag` works out the light that tiles throw on each other, for the recorded frame that is on and the next one.
- Streaks are 8 reads of the recorded light along its motion.
- Between effects every tile turns over.
- The unlit glass takes a trace of the theme's background, held dark so that a light theme does not turn the wall gray.

`play.js` picks the order, the frame and the camera. It has no Qt in it, so the web version uses it as it is.

## Holding 60 frames a second

It draws once for each refresh of the display, and the shader blends between recorded frames. When the graphics card can't keep up:

1. It draws fewer pixels and stretches them, down to 60%. Below that the far tiles shimmer.
2. Then it takes a quality level off, and some pixels back.
3. On a display faster than the card can follow, some frames would stay up for one refresh and some for two. It then draws on every second refresh, or every third, as long as that is still 60 a second.

Where it settled is kept in the settings file, so the next start begins there. It doesn't climb back while it runs. A display slower than 60 looks the same to it as a slow card.

Measured on a small PC with a Radeon 840M, at 2560x1440 and 60 Hz, once settled:

| Quality | Average | Frames over 25 ms | Resolution |
|---|---|---|---|
| Medium, a full round | 59.9 | 5 of 16,034 | 90%, later 85% |
| High, 3 seconds of each effect | 60.0 | 0 of 8,510 | 60% |

At 120 Hz on the same machine, 99.3% of pictures stayed up for exactly two refreshes.

**Very wide screens.** The edge highlights of far tiles are about a pixel wide, so a large dark field of them shows moire. A screen wider than 16:9 therefore shows no more of the wall's width than 16:9 does, with larger tiles.

**Judging speed.** Software drawing is a poor guide: it seems to do skipped work too. `tools/measure` logs real numbers, effect by effect, on an Omarchy machine.

## Prism and Sunrise

Two effects that are not ttfx's. They are in the shuffle with the 37; `extras=off` leaves them out. (Version 1.0 had them off, under a setting called `originals`, which is no longer read.) Nothing in them is recorded: the light is a formula of the time, in `originals.frag`. Its block, room, tube and tone are copied from `glass.frag`, so a change to those has to be made in both. Each tile is also a small lens, which shows an upside-down piece of the light behind the wall.

## Sound

`sound=on` turns it on. `sound.mjs` decides what is heard from the camera and the light: air as the camera moves, soft puffs where light lands and as the tiles turn over, and two quiet notes when the logo is whole. `Sound.qml` plays it from the files in `sound/`, on one display. Without `sound=on` none of it is loaded. On the machine above it costs about 4% of one processor core at full screen.

The short sounds use `MediaPlayer`. Starting Qt's `SoundEffect` again and again locked up the screensaver.

## HDR

`glass.frag` can go up to 8 times brighter than white, when the window's owner sets `hdr` on `Screensaver.qml`. Omarchy can't open an HDR window for a screensaver yet, so this is off, unless the optional add-on in `hdr-addon/` turns it on. The web version uses it on a display that is in HDR.

## The web version

`web/player.js` does what `Screensaver.qml` does. It uses the same shaders, recordings, camera and sound, and rewrites the shaders' headers as it loads. An HDR display gets WebGPU (`web/hdr.js`), everything else WebGL2 (`web/sdr.js`).

- After changing a shader, run `node tools/web/wgsl.mjs`. It needs [naga](https://crates.io/crates/naga-cli).
- `node tools/web/build.mjs` packs one page to open from disk. With `--site` it writes a folder for a website.
- Prism and Sunrise are not in it.

## Not tested

Intel and NVIDIA graphics, several displays at once, 4K, a battery, and an hour without a break.
