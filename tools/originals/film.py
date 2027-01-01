# Draws Prism (0), Sunrise (1) or both and a recorded effect in turn (2) in Qt, off the clock, for looking at.
# With --qml tools/aurora/Screensaver.qml: the mock-up's Prism (0), Aurora (1) and Sunrise (2).
#   xvfb-run python3 tools/originals/film.py OUT EFFECT [t0 t1 step] [--size 1280x720] [--theme name] [--qml file]
# OUT ending in .mp4 makes a clip, otherwise one picture for each time.
import argparse, os, subprocess, sys, tempfile, time
from pathlib import Path
os.environ.setdefault("QT_QUICK_BACKEND", "rhi"); os.environ["QSG_RHI_BACKEND"] = "opengl"; os.environ["QSG_RENDER_LOOP"] = "basic"
from PySide6.QtCore import QUrl, Qt
from PySide6.QtGui import QGuiApplication, QImage
from PySide6.QtQuick import QQuickView
a = argparse.ArgumentParser(); a.add_argument("out"); a.add_argument("only", type=int); a.add_argument("times", nargs="*", type=float)
a.add_argument("--size", default="1280x720"); a.add_argument("--theme", default="tokyo-night"); a.add_argument("--qml", default=str(Path(__file__).parent / "Stage.qml")); a.add_argument("--detail", type=float, default=1); a.add_argument("--level", type=int, default=1); a = a.parse_args()
THEMES = {
  "tokyo-night": "1a1b26 f7768e ff9e64 e0af68 9ece6a 7dcfff 7aa2f7 bb9af7", "gruvbox": "282828 ea6962 e78a4e d8a657 a9b665 89b482 7daea3 d3869b",
  "catppuccin": "1e1e2e f38ba8 fab387 f9e2af a6e3a1 94e2d5 89b4fa cba6f7", "rose-pine-dawn": "faf4ed b4637a ea9d34 ea9d34 286983 56949f 286983 907aa9", "nord": "2e3440 bf616a d08770 ebcb8b a3be8c 88c0d0 81a1c1 b48ead" }
colors = dict(zip("background red orange yellow green cyan blue magenta".split(), ("#" + c for c in THEMES[a.theme].split())))
top = Path(__file__).resolve().parents[2]
for f in [*top.glob("*.frag"), top / "tools/aurora/aurora.glsl"]:
    out = f.with_name(f.stem + ".frag.qsb")
    if out.exists() and out.stat().st_mtime >= f.stat().st_mtime: continue
    with tempfile.TemporaryDirectory() as t: # qsb tells what a shader is from its name
        copy = Path(t) / "x.frag"; copy.write_text(f.read_text()); subprocess.run(["pyside6-qsb", "--glsl", "300 es,330", "-o", out, copy], check=True)
app = QGuiApplication(sys.argv[:1]); w, h = map(int, a.size.split("x"))
v = QQuickView(); v.setFlags(Qt.FramelessWindowHint); v.setResizeMode(QQuickView.SizeRootObjectToView); v.resize(w, h); v.setSource(QUrl.fromLocalFile(str(Path(a.qml).resolve())))
if v.errors(): sys.exit(str(v.errors()))
r = v.rootObject(); r.setProperty("colors", colors); r.setProperty("detail", a.detail); r.setProperty("level", a.level); r.setProperty("only", a.only); v.show()
for _ in range(20): app.processEvents(); time.sleep(0.02)
t0, t1, dt = (a.times + [0, 1, 1])[:3] if len(a.times) == 3 else (0, 1, 1)
r.setProperty("time", t0); v.grabWindow() # the first one also compiles
clip = a.out.endswith(".mp4"); n = round((t1 - t0) / dt); enc = None; spent = time.time()
if clip: enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", a.size, "-r", str(round(1 / dt)), "-i", "-", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
for i in range(n):
    r.setProperty("time", t0 + i * dt); g = v.grabWindow().convertToFormat(QImage.Format_RGBA8888)
    if clip: enc.stdin.write(bytes(g.constBits()))
    else: g.save(f"{a.out}-{t0 + i * dt:05.2f}.png")
print(f"{(time.time() - spent) / n * 1000:.0f} ms a frame")
if enc: enc.stdin.close(); sys.exit(enc.wait())
