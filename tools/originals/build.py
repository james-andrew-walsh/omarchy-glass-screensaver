# Writes, in originals/, logo.png (the logo on the wall's 108 by 60 tiles: itself, its near glow, its far glow) and
# noise.png (smooth noise that repeats), the only pictures the glass originals read.
import numpy as np
from pathlib import Path
from PIL import Image
here = Path(__file__).parents[2]
rows = (here / "tools/film/logo.txt").read_text().rstrip("\n").split("\n")
w, h = max(map(len, rows)), len(rows) * 2
m = np.zeros((60, 108)); x0, y0 = (108 - w) // 2, (60 - h) // 2
for j, r in enumerate(rows):
    for i, c in enumerate(r):
        m[y0 + 2 * j, x0 + i] = c in "█▀"; m[y0 + 2 * j + 1, x0 + i] = c in "█▄"
def blur(a, s):
    n = int(s * 4) + 1; k = np.exp(-np.arange(-n, n + 1) ** 2 / (2 * s * s)); k /= k.sum()
    for ax in (0, 1): a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, n), k, "same")[n:-n], ax, a)
    return a
out = np.stack([m, blur(m, 1.3), blur(m, 5.0)], -1)
Image.fromarray((out * 255 + 0.5).astype("uint8")).save(here / "originals/logo.png")
rng = np.random.default_rng(4); f = np.fft.fftfreq(256)[:, None] ** 2 + np.fft.fftfreq(256) ** 2
ch = []
for scale in (16, 7, 3):
    a = np.fft.ifft2(np.fft.fft2(rng.normal(size=(256, 256))) * np.exp(-f * 2 * (np.pi * scale) ** 2 / 2)).real
    r = a.ravel().argsort().argsort().reshape(a.shape) / a.size  # every value equally common
    ch.append(r)
Image.fromarray(np.pad(np.stack(ch, -1) * 255, ((1, 1), (1, 1), (0, 0)), "wrap").astype("uint8")).save(here / "originals/noise.png")
