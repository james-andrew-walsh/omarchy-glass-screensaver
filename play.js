// What plays when, and where the camera is. Screensaver.qml and the web version both use this, so it is
// plain JavaScript that only works on what it is given: `film` is effects/film.js.

// Omarchy's own screensaver picks each effect at random. This plays them all in a random order, then all
// again in another, so that none comes back too soon. A seed of 0 keeps the recorded order, for tests.
function chance(seed, n) { var x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); }
// It is asked for several times a frame, so the last few are kept
var dealt = {}, deals = 0;
function order(count, seed, round) {
  var key = count + " " + seed + " " + round;
  if (!dealt[key]) { if (deals++ > 7) { dealt = {}; deals = 1; } dealt[key] = deal(count, seed, round); }
  return dealt[key];
}
function deal(count, seed, round) {
  var list = []; for (var i = 0; i < count; i++) list.push(i);
  if (!seed) return list;
  for (var k = count - 1; k > 0; k--) { var j = Math.floor(chance(seed % 9973 + round * 7.31, k) * (k + 1)), v = list[k]; list[k] = list[j]; list[j] = v; }
  // the first one is not the one that just ended
  if (round > 0 && count > 1) { var last = order(count, seed, round - 1)[count - 1]; if (list[0] === last) { list[0] = list[1]; list[1] = last; } }
  return list;
}

function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
function ease(x) { return x * x * x * (x * (6 * x - 15) + 10); }

// The camera's moves for effects without their own: x and y in tiles, distance, yaw, pitch. Times are in
// parts of the effect's length. Long effects start close; short ones show the whole logo from the start.
var LONG = [
  [[0, -16, 0, 58, -0.46, -0.26], [0.45, 14, 0, 64, 0.36, -0.16], [0.88, 0, 0, 118, 0, 0], [1.3, 0, 0, 114, 0, 0]],
  [[0, 0, -8, 66, 0, -0.80], [0.5, 0, -3, 92, -0.08, -0.42], [0.88, 0, 0, 122, 0, 0], [1.3, 0, 0, 119, 0, 0]],
  [[0, 10, 4, 46, 0.42, 0.34], [0.5, 3, 1, 78, 0.18, 0.14], [0.9, 0, 0, 122, 0, 0], [1.3, 0, 0, 118, 0, 0]],
  [[0, 6, 1, 106, 0.26, 0.12], [0.62, -4, 0, 86, -0.20, -0.14], [0.92, 0, 0, 114, 0, 0], [1.3, 0, 0, 110, 0, 0]],
  [[0, 0, 0, 114, -0.12, 0.08], [0.55, 0, 0, 66, 0.10, -0.14], [0.92, 0, 0, 120, 0, 0], [1.3, 0, 0, 116, 0, 0]]
];
var SHORT = [
  [[0, 4, 0, 94, 0.32, 0.14], [0.95, 0, 0, 116, 0, 0], [1.4, 0, 0, 113, 0, 0]],
  [[0, -3, -2, 98, -0.20, -0.32], [0.95, 0, 0, 118, 0, 0], [1.4, 0, 0, 115, 0, 0]],
  [[0, 0, 0, 86, 0.10, -0.10], [0.95, 0, 0, 118, 0, 0], [1.4, 0, 0, 115, 0, 0]]
];

function along(keys, t) {
  var i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  var a = keys[i], b = keys[i + 1], p = keys[i - 1], q = keys[i + 2], T = b[0] - a[0], k = clamp((t - a[0]) / T, 0, 1), k2 = k * k, k3 = k2 * k, out = [];
  for (var n = 1; n < a.length; n++) {
    var m0 = p ? ((b[n] - p[n]) / (b[0] - p[0])) * T : (b[n] - a[n]) * 0.6, m1 = q ? ((q[n] - a[n]) / (q[0] - a[0])) * T : 0;
    out.push((2 * k3 - 3 * k2 + 1) * a[n] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * b[n] + (k3 - k2) * m1);
  }
  return out;
}

// ---- Effects of our own, drawn by originals.frag from the time alone, with nothing recorded. `cue` is what the
// light does, keyed in seconds: for prism how far the beam has come, the fan's angle, its strength and how settled
// the logo is; for sunrise the sun's place in tiles, its strength and how much the logo glows.
var ORIGINALS = [
  { name: "prism", original: 0, seconds: 14,
    cam: [[0, -5, 4, 30, 0.55, -0.42], [2.2, -1, 1, 34, 0.34, -0.30], [5.5, 0, 0, 74, -0.22, -0.16], [9.6, 0, 0, 118, 0, 0], [14, 0, 0, 113, 0.02, 0]],
    cue: [[0, 0, 1.57, 0, 0], [0.2, 0, 1.57, 0, 0], [1.0, 1, 1.57, 0, 0], [1.4, 1, 1.57, 0, 0], [2.4, 1, 2.0, 1, 0], [9.3, 1, 8.85, 1, 0], [10.6, 1, 9.6, 0, 1], [14, 1, 9.6, 0, 1]] },
  { name: "sunrise", original: 1, seconds: 15.5,
    cam: [[0, -10, -20, 34, -0.34, -0.50], [3.5, -5, -15, 48, -0.20, -0.36], [8.5, 0, -3, 96, 0.06, -0.10], [11, 0, 0, 118, 0, 0], [15.5, 0, 0, 113, 0, 0]],
    cue: [[0, 40, 75, 0, 0], [1.2, 41, 73, 0.55, 0], [3.5, 44, 63, 0.9, 0], [8.0, 52, 40, 1, 0.12], [11, 54, 30, 0.95, 0.55], [13, 54, 27, 0.62, 1], [15.5, 54, 26, 0.55, 1]] }
];
// the recorded effects with these among them, or these alone
function withOriginals(film, alone) {
  var own = ORIGINALS.map(function (o) {
    var frames = Math.round(o.seconds * film.FPS), expo = []; for (var i = 0; i < frames; i++) expo.push(1);
    // from `turn` on the light sinks, while the camera goes to where the next effect starts
    return { name: o.name, original: o.original, ink: ["red", "yellow", "blue"], frames: frames, turn: frames - 32, done: frames - 60, cam: o.cam, cue: o.cue, expo: expo };
  });
  return { FPS: film.FPS, ACROSS: film.ACROSS, EFFECTS: alone ? own : film.EFFECTS.concat(own) };
}
// the light's four numbers, and how much of it there is
function light(film, effect, at) {
  var t = at / film.FPS, keys = effect.cue, i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  var a = keys[i], b = keys[i + 1], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), out = []; k = k * k * (3 - 2 * k);
  for (var n = 1; n < 5; n++) out.push(a[n] + (b[n] - a[n]) * k);
  out.push(1 - ease(clamp((at - effect.turn) / 24, 0, 1)));
  return out;
}

// where the camera is, `at` frames into an effect. `luck` is another number for each showing, or 0
function camera(film, effect, at, luck) {
  var t = at / film.FPS, keys = effect.cam, cam;
  if (!keys) {
    var secs = Math.max(2.4, effect.done / film.FPS), moves = secs > 3.4 ? LONG : SHORT;
    keys = moves[Math.floor(chance(luck, 3) * moves.length)]; t /= secs;
  }
  cam = along(keys, t);
  if (effect.spot) { // it follows the laser
    var n = Math.min(Math.floor(at), effect.spot.length - 1), s = effect.spot[n], e = effect.spot[Math.min(n + 1, effect.spot.length - 1)], f = at - Math.floor(at), close = clamp((122 - cam[2]) / 70, 0, 1);
    cam[0] += clamp(s[0] + (e[0] - s[0]) * f, -30, 30) * close; cam[1] += clamp(s[1] + (e[1] - s[1]) * f, -8, 8) * close;
  } else if (luck && !effect.cue) { // now and then the other way round, and never quite the same
    var side = chance(luck, 1) < 0.5 ? -1 : 1; cam[0] *= side; cam[3] *= side * (0.8 + 0.4 * chance(luck, 2)); cam[4] *= 0.85 + 0.3 * chance(luck, 4);
  }
  return cam;
}

// How much of the wall to show, for a screen's shape (width over height) and the camera's distance. From 16:10 to
// 16:9 the wall fills the height. A narrower screen shows more of it, to keep its width. A wider one shows no more
// width than 16:9 does, so its tiles are larger: a wide field of small ones shimmers against the pixels. Close by
// they are large already, so there it gives up less of the height.
function fit(shape, far) {
  if (shape < 1.6) return 1.6 / shape;
  var near = clamp((105 - far) / 55, 0, 1);
  return Math.pow(Math.min(1, 16 / 9 / shape), 1 - 0.4 * near * near * (3 - 2 * near));
}

// The whole state at a time in seconds: which effect, how far into it, and the camera. `turn` counts showings.
function whole(film) { return film.EFFECTS.reduce(function (n, e) { return n + e.frames; }, 0); }
function luck(seed, turn) { return seed ? seed % 9973 + turn * 3.17 + 1 : 0; }
function now(film, seed, time, total) {
  var at = time * film.FPS, round = Math.floor(at / total), list = order(film.EFFECTS.length, seed, round), left = at - round * total, i = 0;
  while (left >= film.EFFECTS[list[i]].frames) left -= film.EFFECTS[list[i++]].frames;
  return { turn: round * list.length + i, at: left };
}
function pick(film, seed, turn) { var n = film.EFFECTS.length; return film.EFFECTS[order(n, seed, Math.floor(turn / n))[turn % n]]; }
function shot(film, seed, turn, at, clock) {
  var effect = pick(film, seed, turn), cam = camera(film, effect, Math.min(at, effect.turn), luck(seed, turn)), n = Math.floor(at), f = at - n;
  if (at > effect.turn) { // while the tiles turn over, on to where the next effect starts
    var to = camera(film, pick(film, seed, turn + 1), 0, luck(seed, turn + 1)), go = ease(clamp((at - effect.turn) / film.FPS / 1.04, 0, 1));
    cam = cam.map(function (v, i) { return v + (to[i] - v) * go; });
  }
  var x = cam[0], y = cam[1], far = cam[2], yaw = cam[3] + 0.008 * Math.sin(clock * 0.7), pitch = cam[4] + 0.0056 * Math.sin(clock * 0.53 + 1);
  var eye = [x + Math.sin(yaw) * Math.cos(pitch) * far, y + Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far];
  var ahead = unit([x - eye[0], y - eye[1], 0.3 - eye[2]]), right = unit(cross(ahead, [0, 1, 0]));
  return { cam: { x: x, y: y, d: far, yaw: yaw, pitch: pitch }, eye: eye, ahead: ahead, right: right, up: cross(right, ahead), far: far, lens: far < 100 ? 0.9 * Math.min(1, (100 - far) / 60) : 0,
    expo: effect.expo[n] + (effect.expo[Math.min(n + 1, effect.frames - 1)] - effect.expo[n]) * f };
}
function unit(a) { var l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
