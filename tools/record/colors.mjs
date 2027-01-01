// Can one recording take any theme's colors? Runs an effect once in pure red, green and blue, mixes
// a theme's three colors by those amounts, and compares each character with ttfx run in the theme.
//   node tools/record/colors.mjs
import fs from "node:fs";
import { loadEffects, newEngine } from "../ttfx/ttfx.js";
await loadEffects(fs.readFileSync(new URL("../ttfx/ttfx.wasm", import.meta.url)));
const logo = fs.readFileSync(new URL("../film/logo.txt", import.meta.url), "utf8").replace(/\n+$/, "");
const COLS = 108, ROWS = 30, SEED = 7;
const PURE = ["ff0000", "00ff00", "0000ff"];
const THEMES = { "tokyo-night": ["7aa2f7", "ad8ee6", "0db9d7"], gruvbox: ["ea6962", "d8a657", "a9b665"], nord: ["88c0d0", "81a1c1", "b48ead"] };
// the options that set each effect's colors, given three
const EFFECTS = {
  beams: (c) => `beams --beam-gradient-stops ${c} --beam-gradient-steps 2 6 --final-gradient-stops ${c} --final-gradient-steps 10`,
  laseretch: (c) => `laseretch --etch-speed 1 --etch-delay 1 --final-gradient-stops ${c} --final-gradient-steps 10`,
  thunderstorm: (c) => `thunderstorm --storm-time 4 --final-gradient-stops ${c} --final-gradient-steps 10`,
  matrix: (c) => `matrix --rain-time 2 --rain-color-gradient ${c} --final-gradient-stops ${c} --final-gradient-steps 10`,
  synthgrid: (c) => `synthgrid --grid-gradient-stops ${c} --text-gradient-stops ${c} --text-gradient-steps 10 --max-active-blocks 0.14`,
  blackhole: (c) => `blackhole --star-colors ${c} --final-gradient-stops ${c} --final-gradient-steps 12`,
};
const rgb = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255];
function* run(command) {
  const e = newEngine(), bytes = new TextEncoder().encode(`--anchor-text c ${command}\n${logo}`);
  new Uint8Array(e.memory.buffer, e.input(bytes.length), bytes.length).set(bytes);
  if (e.start(SEED, 120, COLS, ROWS)) throw new Error(`ttfx refused: ${command}`);
  for (let n; (n = e.step()) >= 0;) yield new Uint32Array(e.memory.buffer.slice(e.cells(), e.cells() + n * 32));
}
for (const [name, command] of Object.entries(EFFECTS)) for (const [theme, stops] of Object.entries(THEMES)) {
  const a = run(command(PURE.join(" "))), b = run(command(stops.join(" "))), mix = stops.map((s) => rgb(parseInt(s, 16)));
  let ticks = 0, cells = 0, moved = 0, sum = 0, off = 0, last = 0; const worst = new Map();
  for (;;) {
    const p = a.next(), q = b.next();
    if (p.done || q.done) { if (p.done !== q.done) moved++; break; }
    ticks++; if (p.value.length !== q.value.length) { moved++; continue; }
    let end = 0;
    for (let o = 0; o < p.value.length; o += 8) {
      if ([0, 1, 2, 3, 4, 7].some((k) => p.value[o + k] !== q.value[o + k])) { moved++; continue; }
      const w = rgb(p.value[o + 5]), t = rgb(q.value[o + 5]);
      const d = Math.max(...[0, 1, 2].map((k) => Math.abs(Math.min(255, (w[0] * mix[0][k] + w[1] * mix[1][k] + w[2] * mix[2][k]) / 255) - t[k])));
      cells++; sum += d; end = Math.max(end, d);
      if (d > 12) { off++; const k = `${p.value[o + 5].toString(16).padStart(6, "0")}>${q.value[o + 5].toString(16).padStart(6, "0")}`; worst.set(k, (worst.get(k) ?? 0) + 1); }
    }
    last = end;
  }
  console.log(name.padEnd(13), theme.padEnd(12), `ticks ${ticks}`, `different motion ${moved}`, `mean error ${(sum / cells).toFixed(1)}`, `over 12: ${((off / cells) * 100).toFixed(1)}%`, `final logo ${last.toFixed(1)}`, [...worst].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => k).join(" "));
}
