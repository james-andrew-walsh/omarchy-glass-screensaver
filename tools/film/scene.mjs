// The film: which effects, in whose colours, how fast, and where the camera is. Runs every effect
// through ttfx, turns characters into light on tiles, and writes one record per frame for render.cpp.
//   node scene.mjs <scene.bin> [marks.json]
import fs from "node:fs";
import { loadEffects, newEngine } from "../ttfx/ttfx.js";
import { BITS, CODES } from "./font.js";

export const FPS = 60, COLS = 108, ROWS = 30, C = COLS, R = ROWS * 2;
const [,, out = "scene.bin", marks] = process.argv;
const logo = fs.readFileSync(new URL("logo.txt", import.meta.url), "utf8").replace(/\n+$/, "");
await loadEffects(fs.readFileSync(new URL("../ttfx/ttfx.wasm", import.meta.url)));

// ---------------------------------------------------------------- the running order
// Colours are the palettes in Omarchy's own themes/<name>/colors.toml. `tps` is ticks of the effect
// played a second (Omarchy's screensaver runs 120), `skip` leaves out ticks at the start, `hold` is
// how long the finished logo stands.
const FULL = 122; // how far off the whole wall is seen
const SHOTS = [
  { name: "beams", theme: "tokyo-night", ink: "c0caf5", bg: "1a1b26", tps: 96, hold: 1.1, seed: 7, skip: 34, dim: (ch) => ("█▀▄".includes(ch) ? 1 : 0.86),
    args: "--beam-gradient-stops ffffff 7aa2f7 ad8ee6 --beam-gradient-steps 2 6 --final-gradient-stops ad8ee6 7aa2f7 0db9d7 c0caf5 --final-gradient-steps 10",
    cam: [[0, { x: -22, y: 3, d: 34, yaw: -0.62, pitch: -0.34 }], [2.6, { x: -6, y: 0, d: 74, yaw: -0.30, pitch: -0.16 }], [4.7, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [6, { x: 0, y: 0, d: FULL - 3, yaw: 0.02, pitch: 0 }]] },
  { name: "laseretch", theme: "gruvbox", ink: "d4be98", bg: "282828", tps: 150, hold: 0.9, seed: 3, skip: 14, follow: true, tail: 0.055, shutter: 0, fixed: "/", dim: (ch) => (ch === "/" ? 0.42 : ".,*".includes(ch) ? 0.5 : 0.75),
    args: "--etch-speed 1 --etch-delay 1 --final-gradient-stops ea6962 d8a657 a9b665 --final-gradient-steps 10",
    cam: [[0, { x: 0, y: 1, d: 40, yaw: 0.46, pitch: -0.42 }], [2.6, { x: 0, y: 1, d: 36, yaw: 0.16, pitch: -0.40 }], [4.0, { x: 0, y: 0, d: 60, yaw: -0.14, pitch: -0.22 }], [5.7, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [7, { x: 0, y: 0, d: FULL - 3, yaw: 0, pitch: 0 }]] },
  { name: "thunderstorm", theme: "catppuccin", ink: "cdd6f4", bg: "1e1e2e", tps: 130, hold: 0.9, seed: 21, skip: 60, shutter: 0.008, dim: (ch, c) => (c === 0x68a3e8 || (c & 255) > 250 && "/\\|".includes(ch) ? 1.6 : "█▀▄".includes(ch) ? 1 : 0.24),
    args: "--storm-time 4 --final-gradient-stops f5c2e7 cba6f7 89b4fa --final-gradient-steps 10",
    cam: [[0, { x: 6, y: 1, d: 104, yaw: 0.20, pitch: 0.10 }], [5, { x: -4, y: 0, d: 88, yaw: -0.16, pitch: -0.12 }], [6.4, { x: 0, y: 0, d: FULL - 8, yaw: 0, pitch: 0 }], [8, { x: 0, y: 0, d: FULL - 12, yaw: 0, pitch: 0 }]] },
  { name: "matrix", theme: "hackerman", ink: "82fb9c", bg: "0b0c16", tps: 190, hold: 1.0, seed: 5, skip: 170, tail: 0.10, dim: (ch, c) => ("█▀▄".includes(ch) ? 1 : c === 0xddf7ff ? 0.7 : 0.34),
    args: "--rain-time 2 --rain-color-gradient 287b51 4fe88f 82fb9c --highlight-color ddf7ff --final-gradient-stops 82fb9c 50f7d4 829dd4 --final-gradient-steps 10",
    cam: [[0, { x: 20, y: 14, d: 30, yaw: 0.50, pitch: 0.50 }], [3.0, { x: 6, y: 4, d: 70, yaw: 0.24, pitch: 0.20 }], [5.2, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [8, { x: 0, y: 0, d: FULL - 4, yaw: 0, pitch: 0 }]] },
  { name: "synthgrid", theme: "ristretto", ink: "e6d9db", bg: "2c2525", tps: 140, hold: 0.9, seed: 11, dim: (ch) => ("█▀▄─│".includes(ch) ? 1 : 0.6),
    args: "--grid-gradient-stops a8a9eb fd6883 --text-gradient-stops f9cc6c fd6883 a8a9eb --text-gradient-steps 10 --max-active-blocks 0.14",
    cam: [[0, { x: 0, y: -8, d: 66, yaw: 0.0, pitch: -0.80 }], [2.4, { x: 0, y: -3, d: 92, yaw: -0.08, pitch: -0.42 }], [4.2, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [6, { x: 0, y: 0, d: FULL - 3, yaw: 0, pitch: 0 }]] },
  { name: "blackhole", theme: "nord", ink: "d8dee9", bg: "2e3440", tps: 165, hold: 5.0, seed: 9, dim: (ch) => ("█▀▄".includes(ch) ? 1 : 0.7), last: true,
    args: "--blackhole-color eceff4 --star-colors bf616a d5967a ebcb8b a3be8c 88c0d0 b48ead --final-gradient-stops 88c0d0 81a1c1 b48ead ebcb8b --final-gradient-steps 12",
    cam: [[0, { x: 0, y: 0, d: 112, yaw: -0.10, pitch: 0.06 }], [3.2, { x: 0, y: 0, d: 62, yaw: 0.06, pitch: -0.10 }], [3.9, { x: 0, y: 0, d: 58, yaw: 0.05, pitch: -0.08 }], [5.0, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [12, { x: 0, y: 0, d: FULL - 5, yaw: 0, pitch: 0 }]] },
];
const CLOSING = [["ttfx's effects, drawn as glass tiles", 0.0], ["an unofficial demo, not an Omarchy project", 0.7], ["effects by TerminalTextEffects (ChrisBuilds)", 1.2]];

// ---------------------------------------------------------------- characters to light
const lin = (v) => Math.pow(v / 255, 2.2), hex = (s) => [0, 2, 4].map((i) => lin(parseInt(s.slice(i, i + 2), 16)));
// how much of its upper and of its lower tile each character fills
const FILL = { "█": [1, 1], "▀": [1, 0], "▄": [0, 1], "▁": [0, 0.25], "▂": [0, 0.5], "▃": [0, 0.75], "▅": [0.25, 1], "▆": [0.5, 1], "▇": [0.75, 1], "▓": [0.75, 0.75], "▒": [0.45, 0.45], "░": [0.18, 0.18], "▉": [0.9, 0.9], "▊": [0.8, 0.8], "▋": [0.7, 0.7], "▌": [0.6, 0.6], "▍": [0.5, 0.5], "▎": [0.4, 0.4], "▏": [0.3, 0.3], "▖": [0, 0.6], "▙": [0.6, 1], "▜": [1, 0.6], "▝": [0.6, 0], "─": [0, 0.9], "│": [0.9, 0.9],
  ".": [0, 0.8], ",": [0, 0.8], "_": [0, 0.8], "o": [0, 1], "'": [0.8, 0], "`": [0.8, 0], "·": [0.8, 0], "°": [0.8, 0], "¤": [1, 0.3], "*": [1, 0.5], "•": [1, 0.2], "◦": [1, 0], "◎": [1, 0.4], "◉": [1, 0.6], "●": [1, 0.6], "|": [0.8, 0.8] };
const fills = new Map(Object.entries(FILL).map(([k, v]) => [k.codePointAt(0), v]));
const fill = (ch) => fills.get(ch) ?? [0.45 + ((ch * 7919) % 97) / 97 * 0.55, 0.45 + ((ch * 104729) % 89) / 89 * 0.55]; // a letter: the two halves differ, and change as it does

function* play(shot) {
  const e = newEngine(), bytes = new TextEncoder().encode(`--anchor-text c ${shot.name} ${shot.args}\n${logo}`);
  new Uint8Array(e.memory.buffer, e.input(bytes.length), bytes.length).set(bytes);
  if (e.start(shot.seed, 120, COLS, ROWS)) throw new Error(`ttfx refused ${shot.name} ${shot.args}`);
  for (let n; (n = e.step()) >= 0;) { const b = e.memory.buffer.slice(e.cells(), e.cells() + n * 32); yield { n, u: new Uint32Array(b), f: new Float32Array(b) }; }
}

const ease = (x) => x * x * x * (x * (6 * x - 15) + 10), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
// a smooth way through the poses, still at both ends
function pose(keys, t) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1], k = clamp((t - t0) / (t1 - t0)), p = keys[i - 1]?.[1], q = keys[i + 2]?.[1], T = t1 - t0, o = {};
  for (const n in a) {
    const m0 = p ? ((b[n] - p[n]) / (t1 - keys[i - 1][0])) * T : (b[n] - a[n]) * 0.6, m1 = q ? ((q[n] - a[n]) / (keys[i + 2][0] - t0)) * T : 0, k2 = k * k, k3 = k2 * k;
    o[n] = (2 * k3 - 3 * k2 + 1) * a[n] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * b[n] + (k3 - k2) * m1;
  }
  return o;
}

// ---------------------------------------------------------------- the frames
const WORDS = 4096, STRIDE = 96 + C * R * 32 + WORDS, N = C * R, fd = fs.openSync(out, "w");
const font = Buffer.alloc(128 * 256); { const raw = Buffer.from(BITS, "base64"); for (let i = 0; i < font.length; i++) font[i] = raw[i >> 3] & (128 >> (i & 7)) ? 255 : 0; }
const code = (c) => CODES[c] ?? c.codePointAt(0);
let frames = 0; const log = [];
fs.writeSync(fd, Buffer.alloc(32)); fs.writeSync(fd, font);
const light = new Float32Array(N * 3), target = new Float32Array(N * 3), speed = new Float32Array(N * 2), lift = new Float32Array(N), before = new Float32Array(N);
let clock = 0;

// the eye gets used to a bright wall, and back again
let expo = 1;
function put(cam, shot, turnAt, words, { fade = 1, fov = 28 } = {}) {
  const buf = Buffer.alloc(STRIDE), F = new Float32Array(buf.buffer, buf.byteOffset, 24), T = new Float32Array(buf.buffer, buf.byteOffset + 96, N * 8);
  const sway = 0.008, yaw = cam.yaw + sway * Math.sin(clock * 0.7), pitch = cam.pitch + sway * 0.7 * Math.sin(clock * 0.53 + 1);
  const eye = [cam.x + Math.sin(yaw) * Math.cos(pitch) * cam.d, cam.y + Math.sin(pitch) * cam.d, Math.cos(yaw) * Math.cos(pitch) * cam.d];
  let sum = 0; for (let i = 0; i < N; i++) sum += Math.min(1.5, light[i * 3] * 0.3 + light[i * 3 + 1] * 0.55 + light[i * 3 + 2] * 0.15); sum /= N;
  expo += (1 / (1 + 2.2 * Math.max(0, sum - 0.09)) - expo) * 0.06;
  F.set([...eye, cam.x, cam.y, 0.3, cam.roll ?? 0, (fov * Math.PI) / 180, cam.d, cam.d < 100 ? 0.9 * clamp((100 - cam.d) / 60) : 0, clock, 1, ...hex(shot.bg).map((v) => 0.004 + v * 0.35), 1, fade * expo, (shot.shutter ?? 1) > 0 ? 1 : 0, 0]);
  for (let i = 0; i < N; i++) {
    const a = turnAt ? turnAt(i % C, Math.floor(i / C)) : 0, o = i * 8;
    T[o] = light[i * 3]; T[o + 1] = light[i * 3 + 1]; T[o + 2] = light[i * 3 + 2]; T[o + 3] = speed[i * 2]; T[o + 4] = speed[i * 2 + 1]; T[o + 5] = a; T[o + 6] = lift[i];
  }
  const I = new Int32Array(buf.buffer, buf.byteOffset + 96 + N * 32, WORDS / 4), G = new Float32Array(I.buffer, I.byteOffset, WORDS / 4);
  let p = 1, m = 0;
  for (const w of words) { if (w.level < 0.004) continue; const s = [...w.text]; G.set([w.x, w.y, w.size, ...w.rgb, w.level], p); I[p + 7] = s.length; p += 8; for (const c of s) I[p++] = code(c); m++; }
  I[0] = m; fs.writeSync(fd, buf); frames++; clock += 1 / FPS;
}

const GAIN = 0.77, REACH = 5;
function strike({ n, u, f }, was, tps, shot) {
  const SHUTTER = shot.shutter ?? 0.050;
  const now = new Map();
  for (let q = 0; q < n; q++) {
    const o = q * 8, x = u[o] + f[o + 2], y = u[o + 1] - f[o + 3], id = u[o + 7], old = was.get(id), [top, low] = fill(u[o + 4]), c = u[o + 5];
    now.set(id, [x, y]);
    let vx = 0, vy = 0; if (old && !shot.fixed?.includes(String.fromCodePoint(u[o + 4]))) { vx = x - old[0]; vy = (y - old[1]) * 2; if (Math.hypot(vx, vy) > 9) vx = vy = 0; } // a cut, not a slide
    vx *= tps * SHUTTER; vy *= tps * SHUTTER; const len = Math.hypot(vx, vy), cut = len > REACH ? REACH / len : 1;
    const k0 = shot.dim?.(String.fromCodePoint(u[o + 4]), c) ?? 1; let rgb = [lin((c >> 16) & 255), lin((c >> 8) & 255), lin(c & 255)]; const g = rgb[0] * 0.3 + rgb[1] * 0.55 + rgb[2] * 0.15;
    rgb = rgb.map((v) => Math.max(0, g + (v - g) * 1.55) * GAIN * k0); // a palette made for flat pixels, a little deeper as light
    for (const [half, k] of [[0, top], [1, low]]) {
      if (!k) continue;
      const X = x, Y = y * 2 + half, ix = Math.floor(X), iy = Math.floor(Y), fx = X - ix, fy = Y - iy;
      for (const [i, j, w] of [[ix, iy, (1 - fx) * (1 - fy)], [ix + 1, iy, fx * (1 - fy)], [ix, iy + 1, (1 - fx) * fy], [ix + 1, iy + 1, fx * fy]]) {
        if (w < 0.04 || i < 0 || j < 0 || i >= C || j >= R) continue;
        const a = j * C + i; for (let z = 0; z < 3; z++) target[a * 3 + z] = Math.max(target[a * 3 + z], rgb[z] * w * k);
        if (len > 0.3) { speed[a * 2] = vx * cut; speed[a * 2 + 1] = -vy * cut; }
      }
    }
    if (len > 0.8) for (let b = 1; b <= Math.min(3, len); b++) {
      const i = Math.round(x - (vx / len) * b), j = Math.round(y * 2 - (vy / len) * b);
      if (i >= 0 && j >= 0 && i < C && j < R) { const a = (j * C + i) * 2; if (Math.hypot(speed[a], speed[a + 1]) < len * 0.7) { speed[a] = vx * cut; speed[a + 1] = -vy * cut; } }
    }
  }
  return now;
}
const slow = Math.exp(-1 / FPS / 0.10);
function settle(dim, tail = 0.17) {
  const decay = Math.exp(-1 / FPS / tail);
  for (let i = 0; i < N; i++) {
    let m = 0; for (let z = 0; z < 3; z++) { const o = i * 3 + z; light[o] = Math.max(target[o], light[o] * decay) * (dim ? dim(i % C, Math.floor(i / C)) : 1); m = Math.max(m, light[o]); }
    lift[i] += (0.30 * Math.min(1, m * 1.3) - lift[i]) * 0.22; speed[i * 2] *= slow; speed[i * 2 + 1] *= slow;
  }
}
// how many tiles have just come on, and where: what the sound listens to
function heard() { let n = 0, sx = 0, sy = 0; for (let i = 0; i < N; i++) { const v = light[i * 3] + light[i * 3 + 1] + light[i * 3 + 2]; if (v > 0.15 && v > before[i] * 1.5) { n++; sx += i % C; sy += Math.floor(i / C); } before[i] = v; } return n ? [n, +(sx / n / C).toFixed(3), +(sy / n / R).toFixed(3)] : [0, 0.5, 0.5]; }

const TURN = 0.42, SWEEP = 0.62; // how long one tile takes to turn over, and the wave to cross
const FRONT = (i, j) => (i / C) * 0.78 + (j / R) * 0.22;
let spot = [0, 0];
SHOTS.forEach((shot, s) => {
  const run = play(shot), said = { shot: shot.name, theme: shot.theme, start: frames / FPS, ticks: [] }; log.push(said);
  let was = new Map(), last, done = false, held = 0, acc = 0, t = 0, ticks = 0, shown = false;
  for (let i = 0; i < (shot.skip ?? 0); i++) { const r = run.next().value; was = strike(r, was, shot.tps, shot); }
  if (shot.follow) spot = [-34, 2];
  while (true) {
    target.fill(0);
    acc += done ? 0 : shot.tps / FPS;
    while (acc >= 1) { acc -= 1; const r = run.next(); if (r.done) { done = true; said.settled = frames / FPS; break; } last = r.value; ticks++; was = strike(last, was, shot.tps, shot); }
    if (done || target.every((v) => v === 0)) strike(last, was, 0, shot);
    settle(null, shot.tail);
    const cam = pose(shot.cam, t);
    if (shot.follow) { // the camera goes where the laser is cutting, as far as it is close
      let x = 0, y = 0, n = 0; for (let q = 0; q < last.n; q++) { const c = last.u[q * 8 + 5], r = (c >> 16) & 255, b = c & 255, ch = last.u[q * 8 + 4]; if (ch === 47 && last.u[q * 8 + 1] > y) { y = last.u[q * 8 + 1]; x = last.u[q * 8]; n = 1; } }
      if (n && !done) { spot[0] += (x - C / 2 - spot[0]) * 0.035; spot[1] += (R / 2 - y * 2 - spot[1]) * 0.03; }
      const near = clamp((FULL - cam.d) / 70); cam.x += clamp(spot[0], -30, 30) * near; cam.y += clamp(spot[1], -8, 8) * near;
    }
    const inn = clamp((t - (s ? 0.35 : 0)) / 0.4), ink = hex(shot.ink), words = [{ text: `ttfx ${shot.name}`, x: 72, y: 984, size: 3, rgb: ink, level: 0.62 * inn }, { text: shot.theme, x: 1920 - 72 - shot.theme.length * 24, y: 984, size: 3, rgb: ink, level: 0.36 * inn }];
    if (shot.last && done) { const gone = 1 - clamp(held / 0.3); words.forEach((w) => (w.level *= gone)); CLOSING.forEach(([text, at], i) => words.push({ text, x: 960 - text.length * (i ? 8 : 12), y: i ? 838 + i * 44 : 800, size: i ? 2 : 3, rgb: ink, level: (i ? 0.5 : 0.95) * clamp((held - 0.3 - at) / 0.4) })); }
    const fade = shot.last && done ? 1 - clamp((held - shot.hold + 0.5) / 0.45) : 1;
    said.ticks.push([...heard(), +(light.reduce((a, b) => a + Math.min(1.5, b), 0) / N).toFixed(4)]);
    put(cam, shot, null, words, { fade });
    t += 1 / FPS; if (done && (held += 1 / FPS) >= shot.hold) break;
  }
  if (shot.last) return;
  // every tile turns over, and the next effect starts on the dark side
  said.turn = frames / FPS; const from = pose(shot.cam, t), next = SHOTS[s + 1], to = pose(next.cam, 0); if (next.follow) { to.x -= 30; to.y += 2; }
  const long = SWEEP + TURN;
  for (let k = 0; k < long; k += 1 / FPS) {
    const at = (i, j) => clamp((k - FRONT(i, j) * SWEEP) / TURN), go = ease(clamp(k / long)), cam = {};
    for (const n in from) cam[n] = mix(from[n], to[n], go);
    settle((i, j) => (at(i, j) > 0.5 ? 0 : 1)); said.ticks.push([0, 0.5, 0.5, 0]);
    const bg = go < 0.5 ? shot : next, ink = hex(shot.ink), gone = 1 - clamp(k / 0.3);
    put(cam, bg, (i, j) => { const a = at(i, j); return a <= 0 || a >= 1 ? 0 : ease(a) * Math.PI; }, [{ text: `ttfx ${shot.name}`, x: 72, y: 984, size: 3, rgb: ink, level: 0.62 * gone }, { text: shot.theme, x: 1920 - 72 - shot.theme.length * 24, y: 984, size: 3, rgb: ink, level: 0.36 * gone }]);
  }
  light.fill(0); speed.fill(0); lift.fill(0); before.fill(0);
});
const head = Buffer.alloc(32); [0x474c4153, C, R, frames, 128, 256, STRIDE, 0].forEach((v, i) => head.writeInt32LE(v, i * 4)); fs.writeSync(fd, head, 0, 32, 0); fs.closeSync(fd);
if (marks) fs.writeFileSync(marks, JSON.stringify({ fps: FPS, frames, shots: log }));
console.log(frames, "frames,", (frames / FPS).toFixed(1), "s;", log.map((l) => `${l.shot} ${l.start.toFixed(1)} settled ${l.settled?.toFixed(1)}`).join(", "));
