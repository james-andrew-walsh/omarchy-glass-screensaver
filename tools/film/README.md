# The demo film

Draws the 45 second film: six ttfx effects over Omarchy's logo, in six Omarchy themes, as lit glass tiles. It uses the processor only and takes about a second for each 1080p frame on four cores. Run from the root of the repo:

```
g++ -O3 -march=native -ffast-math -fopenmp -std=c++20 tools/film/render.cpp -o /tmp/render
node tools/film/scene.mjs /tmp/scene.bin /tmp/marks.json
/tmp/render /tmp/scene.bin 0 9999 1 1920 1080 6 | ffmpeg -f rawvideo -pix_fmt rgb24 -s 1920x1080 -r 60 -i - -c:v libx264 -crf 18 -pix_fmt yuv420p film.mp4
```

For one frame, give its number twice. `scene.bin` is about 570 MB.

| File | What it does |
|---|---|
| `scene.mjs` | The running order (`SHOTS`), and the step that turns characters into light on tiles |
| `render.cpp` | The glass: the full recipe the screensaver's shader simplifies |
| `dump.mjs` | One effect's characters to a file |
| `font.js` | VT323 as pixels, for the film's captions |
| `logo.txt` | Omarchy's `logo.txt` |
