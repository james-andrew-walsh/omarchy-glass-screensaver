"""Finds where light arrives in each recording, for sound.mjs to puff at. Run it after recording effects.
python3 tools/sound/marks.py   needs numpy and Pillow"""
import json, pathlib, re
import numpy as np
from PIL import Image

root = pathlib.Path(__file__).parents[2]
film = (root / "effects/film.js").read_text()
effects = json.loads(film[film.index("EFFECTS =") + 9 :].rsplit("]", 1)[0] + "]")
lines = []
for e in effects:
    im = np.asarray(Image.open(root / f"effects/{e['name']}-light.png")).astype(np.float32) / 255
    rows = im.shape[0] // 60
    lit = im.reshape(rows, 60, 16, 108, 3).transpose(0, 2, 1, 3, 4).reshape(rows * 16, 60, 108, 3)[: e["frames"]].max(-1) ** 2.2
    new = np.maximum(np.diff(lit, axis=0, prepend=lit[:1]), 0)
    amount = np.convolve(new.mean((1, 2)), [0.25, 0.5, 0.25], "same")
    # the strongest arrivals first, each with some quiet round it, and no more than about 1.7 a second
    pops = []
    for f in np.argsort(-amount):
        if len(pops) >= 1.7 * e["done"] / 30 or amount[f] < 0.0006:
            break
        if 3 <= f < e["done"] - 4 and all(abs(int(f) - p[0]) >= 9 for p in pops):
            across = new[f].sum(0)
            side = (across * np.arange(108)).sum() / max(across.sum(), 1e-9) / 53.5 - 1
            pops.append([int(f), round(float(np.clip(side * 1.6, -1, 1)), 2), round(float(np.clip((amount[f] / 0.03) ** 0.6, 0.1, 1)), 2)])
    glow = "".join(str(int(np.clip(round((v / 0.14) ** 0.6 * 9), 0, 9))) for v in lit.mean((1, 2))[::6])
    lines.append(f"  {e['name']}: " + json.dumps({"done": e["done"], "glow": glow, "pops": sorted(pops)}, separators=(",", ":")))
    print(e["name"], len(pops), "in", round(e["done"] / 30, 1), "s")
path = root / "sound.mjs"
path.write_text(re.sub(r"(// marks begin\n).*?(// marks end)", lambda m: m[1] + "const MARKS = {\n" + ",\n".join(lines) + "\n};\n" + m[2], path.read_text(), flags=re.S))
