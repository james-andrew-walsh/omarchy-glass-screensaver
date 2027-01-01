// Records effects for the screensaver: runs each through ttfx, turns characters into light on tiles,
// and writes what the glass shader reads. Everything the animation already decides is worked out
// here, so the shader only has to draw glass.
//   node tools/record/record.mjs            writes effects/*.png and effects/film.js
//   node tools/record/record.mjs waves rain records only those, and keeps the rest of film.js
//   oxipng -o 2 effects/*.png              makes them smaller, the same pixels
//
// Each picture holds a grid of small frames, one pixel to a tile:
//   <name>-light.png  how much of the theme's three colors the tile gives, to the power 1/2.2; what all
//                     three have in common is white
//   <name>-move.png   which way the light travels (red, green)
// The colors are recorded as pure red, green and blue, and stand for the three names in `ink`.
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import fs from "node:fs";
import zlib from "node:zlib";
import { loadEffects, newEngine } from "../ttfx/ttfx.js";

const FPS = 30, STEP = 2, COLS = 108, ROWS = 30, C = COLS, R = ROWS * 2, N = C * R, ACROSS = 16, FULL = 122;
const here = (p) => new URL(p, import.meta.url), out = here("../../effects/");
await loadEffects(fs.readFileSync(here("../ttfx/ttfx.wasm")));
const logo = fs.readFileSync(here("../film/logo.txt"), "utf8").replace(/\n+$/, "");

// First the film's six (tools/film/scene.mjs) and spotlights, each with its own camera. Then the rest of ttfx's
// effects as Omarchy's own screensaver plays them: ttfx's defaults, 120 steps a second. The camera's moves
// for those are in play.js.
const SHOTS = [
  { name: "beams", ink: ["magenta", "blue", "cyan"], tps: 96, hold: 1.1, seed: 7, skip: 34, dim: (ch) => ("█▀▄".includes(ch) ? 1 : 0.86),
    args: "--beam-gradient-stops ffffff 00ff00 ff0000 --beam-gradient-steps 2 6 --final-gradient-stops ff0000 00ff00 0000ff c8c8c8 --final-gradient-steps 10",
    cam: [[0, { x: -22, y: 3, d: 34, yaw: -0.62, pitch: -0.34 }], [2.6, { x: -6, y: 0, d: 74, yaw: -0.30, pitch: -0.16 }], [4.7, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [6, { x: 0, y: 0, d: FULL - 3, yaw: 0.02, pitch: 0 }]] },
  { name: "laseretch", ink: ["red", "yellow", "green"], tps: 150, hold: 0.9, seed: 3, skip: 14, follow: true, tail: 0.055, shutter: 0, fixed: "/", dim: (ch) => (ch === "/" ? 0.42 : ".,*".includes(ch) ? 0.5 : 0.75),
    args: "--etch-speed 1 --etch-delay 1 --final-gradient-stops ff0000 00ff00 0000ff --final-gradient-steps 10",
    cam: [[0, { x: 0, y: 1, d: 40, yaw: 0.46, pitch: -0.42 }], [2.6, { x: 0, y: 1, d: 36, yaw: 0.16, pitch: -0.40 }], [4.0, { x: 0, y: 0, d: 60, yaw: -0.14, pitch: -0.22 }], [5.7, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [7, { x: 0, y: 0, d: FULL - 3, yaw: 0, pitch: 0 }]] },
  { name: "thunderstorm", ink: ["red", "magenta", "blue"], tps: 130, hold: 0.9, seed: 21, skip: 60, shutter: 0.008, tint: { 0xaaaaff: 0x6060ff }, dim: (ch, c) => (c === 0x9090ff || ((c & 255) > 250 && "/\\|".includes(ch)) ? 1.6 : "█▀▄".includes(ch) ? 1 : 0.24),
    args: "--storm-time 4 --lightning-color 9090ff --final-gradient-stops ff0000 00ff00 0000ff --final-gradient-steps 10",
    cam: [[0, { x: 6, y: 1, d: 104, yaw: 0.20, pitch: 0.10 }], [5, { x: -4, y: 0, d: 88, yaw: -0.16, pitch: -0.12 }], [6.4, { x: 0, y: 0, d: FULL - 8, yaw: 0, pitch: 0 }], [8, { x: 0, y: 0, d: FULL - 12, yaw: 0, pitch: 0 }]] },
  { name: "matrix", ink: ["green", "cyan", "blue"], tps: 190, hold: 1.0, seed: 5, skip: 170, tail: 0.10, dim: (ch, c) => ("█▀▄".includes(ch) ? 1 : c === 0xffe8e8 ? 0.7 : 0.34),
    args: "--rain-time 2 --rain-color-gradient 700000 d00000 ff0000 --highlight-color ffe8e8 --final-gradient-stops ff0000 00ff00 0000ff --final-gradient-steps 10",
    cam: [[0, { x: 20, y: 14, d: 30, yaw: 0.50, pitch: 0.50 }], [3.0, { x: 6, y: 4, d: 70, yaw: 0.24, pitch: 0.20 }], [5.2, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [8, { x: 0, y: 0, d: FULL - 4, yaw: 0, pitch: 0 }]] },
  { name: "synthgrid", ink: ["yellow", "red", "magenta"], tps: 140, hold: 0.9, seed: 11, dim: (ch) => ("█▀▄─│".includes(ch) ? 1 : 0.6),
    args: "--grid-gradient-stops 0000ff 00ff00 --text-gradient-stops ff0000 00ff00 0000ff --text-gradient-steps 10 --max-active-blocks 0.14",
    cam: [[0, { x: 0, y: -8, d: 66, yaw: 0.0, pitch: -0.80 }], [2.4, { x: 0, y: -3, d: 92, yaw: -0.08, pitch: -0.42 }], [4.2, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [6, { x: 0, y: 0, d: FULL - 3, yaw: 0, pitch: 0 }]] },
  { name: "blackhole", ink: ["cyan", "blue", "magenta"], tps: 165, hold: 2.0, seed: 9, skip: 0, dim: (ch) => ("█▀▄".includes(ch) ? 1 : 0.7),
    args: "--blackhole-color ffffff --star-colors ff0000 00ff00 0000ff --final-gradient-stops ff0000 00ff00 0000ff c8c8c8 --final-gradient-steps 12",
    cam: [[0, { x: 0, y: 0, d: 112, yaw: -0.10, pitch: 0.06 }], [3.2, { x: 0, y: 0, d: 62, yaw: 0.06, pitch: -0.10 }], [3.9, { x: 0, y: 0, d: 58, yaw: 0.05, pitch: -0.08 }], [5.0, { x: 0, y: 0, d: FULL, yaw: 0, pitch: 0 }], [12, { x: 0, y: 0, d: FULL - 5, yaw: 0, pitch: 0 }]] },
  { name: "spotlights", ink: ["magenta", "blue", "cyan"], tps: 120, hold: 0.9, seed: 7, dim: () => 1,
    args: "--final-gradient-stops ff0000 00ff00 0000ff --final-gradient-steps 12",
    cam: [[0, { x: -16, y: 0, d: 58, yaw: -0.46, pitch: -0.26 }], [2.6, { x: 14, y: 0, d: 64, yaw: 0.36, pitch: -0.16 }], [4.8, { x: 0, y: 0, d: FULL - 4, yaw: 0, pitch: 0 }], [8, { x: 0, y: 0, d: FULL - 8, yaw: 0, pitch: 0 }]] },
  ...[
  ["binarypath", "green cyan blue", "--binary-colors 500000 900000 e00000 ff6060"],
  ["bouncyballs", "yellow green cyan", "--ball-colors ff0000 00ff00 0000ff"],
  ["bubbles", "magenta blue green", "--bubble-colors ff0000 00ff00 0000ff --pop-color ffffff"],
  ["burn", "red yellow magenta", "--starting-color 707070 --burn-colors ffffff 00ff00 ff0000 800000 300000"],
  ["colorshift", "red yellow blue", "--gradient-stops ff0000 00ff00 0000ff ff0000"],
  ["crumble", "orange yellow red", ""],
  ["decrypt", "green cyan yellow", "--ciphertext-colors 800000 c00000 ff0000"],
  ["errorcorrect", "red green blue", "--error-color ff0000 --correct-color 00ff00"],
  ["expand", "cyan blue magenta", ""],
  ["fireworks", "red yellow cyan", "--firework-colors ff0000 00ff00 0000ff ffffff"],
  ["highlight", "blue magenta red", ""],
  ["middleout", "green blue magenta", ""],
  ["orbittingvolley", "yellow orange red", ""],
  ["overflow", "yellow cyan blue", "--overflow-gradient-stops ff0000 00ff00 ff0000"],
  ["pour", "blue cyan green", ""],
  ["print", "green yellow orange", "", // it prints along the bottom row
    [[0, { x: -22, y: -24, d: 44, yaw: -0.30, pitch: 0.34 }], [3.4, { x: 12, y: -16, d: 66, yaw: 0.22, pitch: 0.18 }], [7.0, { x: 0, y: 0, d: FULL - 3, yaw: 0, pitch: 0 }], [9, { x: 0, y: 0, d: FULL - 7, yaw: 0, pitch: 0 }]]],
  ["rain", "blue cyan magenta", "--rain-colors 500000 800000 b00000 e00000 ff3030 ff7070 ffb0b0"],
  ["randomsequence", "magenta red yellow", ""],
  ["rings", "magenta cyan yellow", "--ring-colors ff0000 00ff00 0000ff"],
  ["scattered", "cyan green yellow", ""],
  ["slice", "red magenta blue", ""],
  ["slide", "yellow green cyan", ""],
  ["smoke", "magenta blue cyan", ""],
  ["spray", "green cyan magenta", ""],
  ["swarm", "blue yellow magenta", "--base-color ff0000 --flash-color 00ff00"],
  ["sweep", "orange red magenta", ""],
  ["unstable", "orange cyan blue", "--unstable-color ff0000"],
  ["vhstape", "red green blue", ""],
  ["waves", "yellow orange blue", "--wave-gradient-stops ff0000 00ff00 0000ff 00ff00 ff0000"],
  ["wipe", "cyan magenta blue", ""],
  ].map(([name, ink, args, cam]) => ({ name, cam, ink: ink.split(" "), tps: 120, hold: 1.0, seed: 7, dim: (ch) => ("█▀▄".includes(ch) ? 1 : 0.75), args: `${args} --final-gradient-stops ff0000 00ff00 0000ff` })),
];

const FILL = { "█": [1, 1], "▀": [1, 0], "▄": [0, 1], "▁": [0, 0.25], "▂": [0, 0.5], "▃": [0, 0.75], "▅": [0.25, 1], "▆": [0.5, 1], "▇": [0.75, 1], "▓": [0.75, 0.75], "▒": [0.45, 0.45], "░": [0.18, 0.18], "▉": [0.9, 0.9], "▊": [0.8, 0.8], "▋": [0.7, 0.7], "▌": [0.6, 0.6], "▍": [0.5, 0.5], "▎": [0.4, 0.4], "▏": [0.3, 0.3], "▖": [0, 0.6], "▙": [0.6, 1], "▜": [1, 0.6], "▝": [0.6, 0], "─": [0, 0.9], "│": [0.9, 0.9],
  ".": [0, 0.8], ",": [0, 0.8], "_": [0, 0.8], "o": [0, 1], "'": [0.8, 0], "`": [0.8, 0], "·": [0.8, 0], "°": [0.8, 0], "¤": [1, 0.3], "*": [1, 0.5], "•": [1, 0.2], "◦": [1, 0], "◎": [1, 0.4], "◉": [1, 0.6], "●": [1, 0.6], "|": [0.8, 0.8] };
const fills = new Map(Object.entries(FILL).map(([k, v]) => [k.codePointAt(0), v]));
const fill = (ch) => fills.get(ch) ?? [0.45 + ((ch * 7919) % 97) / 97 * 0.55, 0.45 + ((ch * 104729) % 89) / 89 * 0.55];

function* play(shot) {
  const e = newEngine(), bytes = new TextEncoder().encode(`--anchor-text c ${shot.name} ${shot.args}\n${logo}`);
  new Uint8Array(e.memory.buffer, e.input(bytes.length), bytes.length).set(bytes);
  if (e.start(shot.seed, 120, COLS, ROWS)) throw new Error(`ttfx refused ${shot.name} ${shot.args}`);
  for (let n; (n = e.step()) >= 0;) { const b = e.memory.buffer.slice(e.cells(), e.cells() + n * 32); yield { n, u: new Uint32Array(b), f: new Float32Array(b) }; }
}
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ---------------------------------------------------------------- characters to light
// `light` is held to the power 1/2.2, where ttfx mixes its colors, so the shader's mix is exact.
const G = 1 / 2.2, GAIN = 0.77, REACH = 5, SIM = FPS * STEP;
const light = new Float32Array(N * 3), target = new Float32Array(N * 3), speed = new Float32Array(N * 2);
// how strongly a tile burns. Two colors on one tile never mix, or red and green would pass for white: the stronger wins, and white is the strongest
const strong = (a, o) => a[o] + a[o + 1] + a[o + 2] - 1.3 * Math.min(a[o], a[o + 1], a[o + 2]);
function strike({ n, u, f }, was, tps, shot) {
  const now = new Map(), SHUTTER = shot.shutter ?? 0.050;
  for (let q = 0; q < n; q++) {
    const o = q * 8, x = u[o] + f[o + 2], y = u[o + 1] - f[o + 3], id = u[o + 7], old = was.get(id), [top, low] = fill(u[o + 4]), c = u[o + 5], ch = String.fromCodePoint(u[o + 4]);
    now.set(id, [x, y]);
    let vx = 0, vy = 0; if (old && !shot.fixed?.includes(ch)) { vx = x - old[0]; vy = (y - old[1]) * 2; if (Math.hypot(vx, vy) > 9) vx = vy = 0; }
    vx *= tps * SHUTTER; vy *= tps * SHUTTER; const len = Math.hypot(vx, vy), cut = len > REACH ? REACH / len : 1;
    const own = shot.tint?.[c] ?? c, amounts = [(own >> 16) & 255, (own >> 8) & 255, own & 255].map((v) => v / 255), k0 = shot.dim(ch, c) * GAIN;
    for (const [half, k] of [[0, top], [1, low]]) {
      if (!k) continue;
      const Y = y * 2 + half, ix = Math.floor(x), iy = Math.floor(Y), fx = x - ix, fy = Y - iy;
      for (const [i, j, w] of [[ix, iy, (1 - fx) * (1 - fy)], [ix + 1, iy, fx * (1 - fy)], [ix, iy + 1, (1 - fx) * fy], [ix + 1, iy + 1, fx * fy]]) {
        if (w < 0.04 || i < 0 || j < 0 || i >= C || j >= R) continue;
        const a = j * C + i, much = Math.pow(w * k * k0, G); const mine = amounts.map((v) => v * much); if (strong(mine, 0) > strong(target, a * 3)) target.set(mine, a * 3);
        if (len > 0.3) { speed[a * 2] = vx * cut; speed[a * 2 + 1] = vy * cut; }
      }
    }
    if (len > 0.8) for (let b = 1; b <= Math.min(3, len); b++) {
      const i = Math.round(x - (vx / len) * b), j = Math.round(y * 2 - (vy / len) * b);
      if (i >= 0 && j >= 0 && i < C && j < R) { const a = (j * C + i) * 2; if (Math.hypot(speed[a], speed[a + 1]) < len * 0.7) { speed[a] = vx * cut; speed[a + 1] = vy * cut; } }
    }
  }
  return now;
}
const slow = Math.exp(-1 / SIM / 0.10);
function settle(on, tail = 0.17) {
  const decay = Math.exp(-1 / SIM / tail * G);
  for (let i = 0; i < N; i++) {
    const o = i * 3, fresh = strong(target, o) >= strong(light, o) * decay, left = on ? on(i % C, Math.floor(i / C)) : 1;
    for (let z = 0; z < 3; z++) light[o + z] = (fresh ? target[o + z] : light[o + z] * decay) * left;
    speed[i * 2] *= slow; speed[i * 2 + 1] *= slow;
  }
}

// ---------------------------------------------------------------- pictures
function png(file, w, h, rgb) {
  const crc = (b) => { const x = Buffer.alloc(4); x.writeUInt32BE(zlib.crc32(b)); return x; };
  const part = (type, data) => { const n = Buffer.alloc(4); n.writeUInt32BE(data.length); const b = Buffer.concat([Buffer.from(type), data]); return Buffer.concat([n, b, crc(b)]); };
  const pack = (up) => { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { const o = y * (w * 3 + 1); raw[o] = up ? 2 : 0; for (let x = 0; x < w * 3; x++) raw[o + 1 + x] = rgb[y * w * 3 + x] - (up && y ? rgb[(y - 1) * w * 3 + x] : 0); } return zlib.deflateSync(raw, { level: 9 }); };
  const body = [pack(true), pack(false)].sort((a, b) => a.length - b.length)[0], head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  fs.writeFileSync(new URL(file, out), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", body), part("IEND", Buffer.alloc(0))]));
}
function sheet(file, w, h, frames) {
  const H = Math.ceil(frames.length / ACROSS), all = Buffer.alloc(w * ACROSS * h * H * 3);
  frames.forEach((f, n) => { for (let y = 0; y < h; y++) f.copy(all, ((Math.floor(n / ACROSS) * h + y) * ACROSS + (n % ACROSS)) * w * 3, y * w * 3, (y + 1) * w * 3); });
  png(file, w * ACROSS, h * H, all);
}
const bytes = (a, f) => Buffer.from(Array.from(a, (v) => clamp(Math.round(f(v) * 255), 0, 255)));

const TURN = 0.42, SWEEP = 0.62, FRONT = (i, j) => (i / C) * 0.78 + (j / R) * 0.22, long = SWEEP + TURN, dt = 1 / SIM, round = (v) => +v.toFixed(3);

function record(shot) {
  const run = play(shot), pics = { light: [], move: [] }, exposures = [], follow = []; let count = 0, spot = [-34, 2], expo = 1;
  const keep = () => {
    let sum = 0; for (let i = 0; i < N; i++) sum += Math.min(1.5, Math.pow(Math.min(1.2, light[i * 3] + light[i * 3 + 1] + light[i * 3 + 2] - 2 * Math.min(light[i * 3], light[i * 3 + 1], light[i * 3 + 2])), 2.2) * 0.45); sum /= N;
    expo += (1 / (1 + 2.2 * Math.max(0, sum - 0.09)) - expo) * 0.06;
    if (count++ % STEP) return;
    const move = Buffer.alloc(N * 3); for (let i = 0; i < N; i++) { move[i * 3] = 128 + Math.round(speed[i * 2] / REACH * 127); move[i * 3 + 1] = 128 + Math.round(speed[i * 2 + 1] / REACH * 127); }
    pics.light.push(bytes(light, (v) => v)); pics.move.push(move); exposures.push(round(expo)); if (shot.follow) follow.push(spot.map(round));
  };
  let was = new Map(), last, done = false, held = 0, acc = 0, ends = 0;
  for (let i = 0; i < (shot.skip ?? 0); i++) was = strike(run.next().value, was, shot.tps, shot);
  while (true) {
    target.fill(0); acc += done ? 0 : shot.tps / SIM;
    while (acc >= 1) { acc -= 1; const r = run.next(); if (r.done) { done = true; ends = exposures.length; break; } last = r.value; was = strike(last, was, shot.tps, shot); }
    if (done || target.every((v) => v === 0)) strike(last, was, 0, shot);
    settle(null, shot.tail);
    if (shot.follow) {
      let x = 0, y = 0, n = 0; for (let q = 0; q < last.n; q++) if (last.u[q * 8 + 4] === 47 && last.u[q * 8 + 1] > y) { y = last.u[q * 8 + 1]; x = last.u[q * 8]; n = 1; }
      if (n && !done) { spot[0] += (x - C / 2 - spot[0]) * 0.035; spot[1] += (R / 2 - y * 2 - spot[1]) * 0.03; }
    }
    keep(); if (done && (held += dt) >= shot.hold) break;
  }
  // every tile turns over; the light goes off once it is past its edge
  const turn = exposures.length;
  target.fill(0);
  for (let k = 0; k < long; k += dt) { settle((i, j) => (clamp((k - FRONT(i, j) * SWEEP) / TURN) > 0.5 ? 0 : 1)); keep(); }
  sheet(`${shot.name}-light.png`, C, R, pics.light); sheet(`${shot.name}-move.png`, C, R, pics.move);
  const cam = shot.cam?.map(([t, c]) => [t, c.x, c.y, c.d, c.yaw, c.pitch]);
  return { name: shot.name, ink: shot.ink, frames: exposures.length, turn, done: ends, ...(cam && { cam }), ...(shot.follow && { spot: follow }), expo: exposures };
}

// each effect is recorded by a process of its own, as many at a time as there are processors
if (process.argv[2] === "--one") process.stdout.write(JSON.stringify(record(SHOTS.find((s) => s.name === process.argv[3]))));
else {
  fs.mkdirSync(out, { recursive: true });
  const wanted = process.argv.slice(2), film = new Map(), todo = SHOTS.filter((s) => !wanted.length || wanted.includes(s.name));
  if (wanted.length) for (const line of fs.readFileSync(new URL("film.js", out), "utf8").split("\n")) if (line.startsWith('{"name"')) { const e = JSON.parse(line.replace(/,$/, "")); film.set(e.name, e); }
  const one = (name) => new Promise((good, bad) => { let text = ""; const p = spawn(process.execPath, [process.argv[1], "--one", name], { stdio: ["ignore", "pipe", "inherit"] }); p.stdout.on("data", (d) => (text += d)); p.on("close", (code) => (code ? bad(new Error(`${name} failed`)) : good(JSON.parse(text)))); });
  await Promise.all(Array.from({ length: availableParallelism() }, async () => { for (let s; (s = todo.shift());) { const e = await one(s.name); film.set(e.name, e); console.log(e.name, e.frames, "frames, turns at", e.turn); } }));
  const list = SHOTS.filter((s) => film.has(s.name)).map((s) => JSON.stringify(film.get(s.name)));
  fs.writeFileSync(new URL("film.js", out), `// Written by tools/record/record.mjs. Each effect: its three theme colors, how many frames, the frame where\n// the tiles start to turn over, the frame where the effect is done, the camera's keys if it has its own (seconds,\n// x, y, distance, yaw, pitch), where the laser is for the camera to follow, and the exposure of each frame.\nvar FPS = ${FPS}, ACROSS = ${ACROSS};\nvar EFFECTS = [\n${list.join(",\n")}\n];\n`);
}
