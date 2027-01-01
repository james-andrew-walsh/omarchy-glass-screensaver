// The sound of the glass: air that moves when the camera does, small puffs where light arrives, a run of
// them as the tiles turn over, and a breath of glass when the logo is whole. Off until someone asks.
// Everything is made here; there are no recordings. A web page uses makeSound; Sound.qml uses listen and
// plays files that tools/sound/render.mjs makes with the same voices.
//
//   const sound = makeSound();
//   button.onclick = () => (sound.playing ? sound.off() : sound.on());   on() has to be inside a click
//   sound.frame({ dt, cam: { x, y, d, yaw, pitch }, turning, effect, frame, bright });   once a drawn frame
//
// cam is in tiles and radians, turning is seconds since the tiles began to turn over or -1, effect and
// frame say where a recording is (leave them out without one), bright is how much light there is, 0 to 1.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---- what to listen for
// Written by tools/sound/marks.py from the recordings. `pops`: where light arrives, as frame, side (-1 to 1)
// and strength (0 to 1). `glow`: how much light is on the wall, a digit for every 6 frames. `done`: the logo is whole.
// marks begin
const MARKS = {
  beams: {"done":137,"glow":"3455554555445554322123555555531000","pops":[[3,0.08,0.44],[17,0.07,0.52],[26,-0.08,0.5],[37,0.09,0.43],[47,0.3,0.53],[62,-0.1,0.39],[72,0.05,0.55],[82,0.1,0.44]]},
  laseretch: {"done":185,"glow":"12223333333333444444444444444444444421000","pops":[[11,-0.58,0.31],[25,-0.31,0.31],[37,0.04,0.31],[49,0.09,0.31],[64,0.45,0.34],[81,0.55,0.31],[91,0.78,0.31],[103,1.0,0.3],[123,0.89,0.31],[143,-0.68,0.32],[152,-0.85,0.29]]},
  thunderstorm: {"done":170,"glow":"22234559677654555566889755555555542100","pops":[[30,0.04,0.42],[42,-0.03,1.0],[53,-0.08,0.59],[63,0.29,0.45],[84,0.26,0.46],[96,0.2,0.47],[105,0.15,0.49],[118,0.02,1.0],[132,0.01,0.64],[147,-0.13,0.4]]},
  matrix: {"done":138,"glow":"2346677777777788888887555555421000","pops":[[12,0.02,0.57],[21,0.12,0.74],[30,-0.06,0.61],[39,0.06,0.47],[48,0.07,0.37],[57,0.18,0.34],[82,-0.08,0.31],[123,0.02,0.5]]},
  synthgrid: {"done":83,"glow":"146676767667765555521000","pops":[[9,-0.75,0.66],[22,0.66,0.64],[35,-0.71,0.64],[48,0.29,0.62],[61,0.38,0.73]]},
  blackhole: {"done":190,"glow":"22333333333222111221176544455555555555555532100","pops":[[23,-0.19,0.21],[42,-0.03,0.23],[51,-0.0,0.27],[60,-0.02,0.21],[97,-0.01,0.31],[108,-0.01,0.34],[123,-0.02,0.89],[132,0.02,0.29],[143,-0.02,0.23],[152,-0.0,0.32],[161,0.09,0.26]]},
  spotlights: {"done":175,"glow":"112333323321133322233333443345555532100","pops":[[7,1.0,0.16],[16,-0.08,0.24],[50,-0.52,0.28],[77,-0.22,0.28],[86,0.68,0.17],[112,-0.16,0.32],[123,0.06,0.17],[132,-0.19,0.29],[145,-0.07,0.3],[164,-0.05,0.28]]},
  binarypath: {"done":280,"glow":"156665666666666666566665666665666666665554332345555532100","pops":[[5,0.24,0.54],[14,0.18,0.5],[31,0.19,0.48],[42,-0.04,0.5],[60,-0.07,0.49],[77,-0.07,0.52],[90,0.04,0.53],[118,0.07,0.55],[131,-0.17,0.52],[141,-0.24,0.48],[150,-0.05,0.49],[163,0.02,0.55],[180,-0.03,0.47],[189,-0.07,0.55],[201,0.09,0.52],[217,-0.01,0.53]]},
  bouncyballs: {"done":177,"glow":"0024444545555556666566665555555555531000","pops":[[12,-0.11,0.32],[21,0.03,0.44],[38,0.21,0.43],[53,0.09,0.42],[66,0.04,0.46],[78,0.08,0.42],[89,0.2,0.44],[98,0.02,0.42],[107,-0.06,0.37],[118,0.16,0.4],[129,-0.13,0.36]]},
  bubbles: {"done":255,"glow":"00013566667777776677777666678777765555555555555531000","pops":[[26,-0.1,0.5],[35,-0.1,0.66],[51,-0.25,0.58],[60,-0.04,0.67],[69,-0.06,0.73],[82,-0.13,0.66],[91,-0.17,0.49],[101,-0.04,0.53],[111,-0.12,0.67],[127,-0.13,0.61],[136,0.25,0.42],[158,-0.09,0.48],[167,0.45,0.6],[176,0.81,0.45],[185,0.35,0.5]]},
  burn: {"done":132,"glow":"223333333444444444555555555421000","pops":[[25,-0.76,0.22],[35,-0.39,0.22],[45,-0.24,0.22],[55,-0.16,0.28],[64,0.16,0.25],[78,0.45,0.24],[91,0.31,0.15],[102,0.75,0.15]]},
  colorshift: {"done":79,"glow":"555555555555555555421000","pops":[[13,0.06,0.46],[23,-0.05,0.47],[38,-0.01,0.46],[62,0.06,0.46],[72,-0.05,0.46]]},
  crumble: {"done":122,"glow":"3333333222112221147655555531000","pops":[[49,0.05,0.22],[69,0.03,0.2],[78,-0.02,0.17],[103,-0.01,0.65]]},
  decrypt: {"done":238,"glow":"01122223333444444444444444555555555555555555532100","pops":[[9,0.84,0.12],[23,0.61,0.13],[35,0.58,0.11],[44,0.67,0.13],[61,-0.4,0.11],[70,0.02,0.41],[79,-0.02,0.21],[88,-0.02,0.2],[100,0.05,0.21],[111,-0.13,0.22],[125,0.2,0.19],[137,-0.05,0.2],[147,0.03,0.18],[159,0.04,0.14]]},
  errorcorrect: {"done":112,"glow":"55555555555555555555555532100","pops":[[22,-0.02,0.1],[34,-0.1,0.18],[49,-0.09,0.21],[65,0.29,0.16],[76,-0.08,0.19],[86,0.19,0.17],[95,-0.04,0.15]]},
  expand: {"done":30,"glow":"0345555555421000","pops":[[3,-0.01,0.26],[12,-0.05,0.3]]},
  fireworks: {"done":306,"glow":"00101013433555566555655555676667766676666666655555555555421000","pops":[[42,-0.84,0.54],[64,0.23,0.69],[73,-0.15,0.48],[85,0.65,0.72],[94,0.06,0.44],[108,0.04,0.36],[117,0.16,0.61],[129,0.13,0.49],[138,-0.35,0.53],[148,-0.4,0.39],[157,0.14,0.72],[170,-0.67,0.55],[181,0.38,0.64],[190,0.31,0.47],[199,-0.22,0.35],[211,0.26,0.67],[228,-0.56,0.48],[240,-0.16,0.35]]},
  highlight: {"done":32,"glow":"5556555555531000","pops":[[14,0.15,0.44],[23,0.08,0.23]]},
  middleout: {"done":34,"glow":"0226655555532100","pops":[[9,-0.02,0.15],[18,-0.0,0.99]]},
  orbittingvolley: {"done":268,"glow":"1343334333333333444455555555555555555556666655555532100","pops":[[9,0.03,0.39],[18,-0.07,0.32],[34,0.12,0.35],[48,0.05,0.28],[94,-0.04,0.29],[103,0.02,0.36],[118,-0.07,0.4],[134,0.04,0.47],[149,0.01,0.42],[158,-0.05,0.3],[180,0.07,0.31],[203,0.14,0.31],[212,0.13,0.29],[226,0.01,0.36],[242,-0.03,0.47],[251,0.14,0.39]]},
  overflow: {"done":17,"glow":"2998655532100","pops":[[6,0.03,1.0]]},
  pour: {"done":121,"glow":"0234455566666666666555555521000","pops":[[20,-0.06,0.45],[35,0.24,0.42],[45,-0.36,0.48],[54,0.11,0.55],[63,0.47,0.48],[72,-0.36,0.47],[100,-0.21,0.44]]},
  print: {"done":213,"glow":"0112222232233333433444444445555555575555532100","pops":[[9,-0.81,0.24],[22,0.3,0.34],[37,-0.83,0.15],[46,0.14,0.35],[69,0.23,0.38],[84,-0.83,0.15],[93,0.12,0.38],[116,0.19,0.42],[131,-0.83,0.15],[140,0.15,0.43],[163,0.23,0.46],[187,0.12,0.47],[206,-0.03,0.89]]},
  rain: {"done":87,"glow":"0113444555556655555531000","pops":[[23,-0.01,0.43],[39,0.12,0.46],[48,0.07,0.41],[57,-0.04,0.38],[66,0.14,0.35]]},
  randomsequence: {"done":67,"glow":"0012233444555555421000","pops":[[22,-0.11,0.13],[36,-0.09,0.12],[45,-0.09,0.12],[54,0.04,0.11]]},
  rings: {"done":350,"glow":"555558766666659888888876566666698888888755666667988888897555555531000","pops":[[26,0.03,1.0],[35,-0.03,0.53],[46,0.05,0.54],[62,0.01,0.47],[71,0.05,0.5],[82,0.02,1.0],[128,-0.12,0.72],[147,-0.09,0.56],[156,-0.08,0.52],[168,-0.13,0.53],[182,-0.07,1.0],[191,-0.08,0.44],[219,0.04,0.41],[229,0.05,0.68],[247,0.11,0.52],[259,0.07,0.52],[274,0.13,0.52],[283,0.04,1.0],[292,0.14,0.45],[327,0.0,1.0]]},
  scattered: {"done":51,"glow":"7799866555555531000","pops":[[8,-0.02,1.0],[17,0.1,0.86],[26,-0.07,0.36]]},
  slice: {"done":41,"glow":"00565555555532100","pops":[[12,-0.0,0.78],[21,-0.03,0.43],[30,0.0,0.15]]},
  slide: {"done":37,"glow":"01245555555421000","pops":[[10,-1.0,0.24],[19,-0.48,0.43],[28,0.29,0.34]]},
  smoke: {"done":69,"glow":"3334445555555555531000","pops":[[10,-0.75,0.29],[19,-0.68,0.48],[31,-0.12,0.53],[43,0.59,0.36]]},
  spray: {"done":108,"glow":"02334444445554455555555421000","pops":[[11,0.11,0.38],[25,0.19,0.34],[34,0.33,0.29],[43,0.41,0.3],[59,0.16,0.29],[68,0.11,0.24],[78,-0.11,0.1]]},
  swarm: {"done":984,"glow":"0112222222233443333332223334444443333433333334444444444434433333444455444544444444444455554554444444555555544555555555555555555566655555555665665555555555555555555555555421000","pops":[[16,-0.29,0.22],[59,-0.5,0.25],[68,0.36,0.37],[79,0.71,0.41],[88,0.38,0.28],[97,0.8,0.27],[108,1.0,0.31],[145,0.36,0.28],[160,0.32,0.37],[172,0.48,0.37],[185,-0.08,0.4],[194,-0.13,0.25],[205,0.18,0.22],[221,-0.09,0.3],[258,0.05,0.24],[268,-0.35,0.35],[282,-0.71,0.39],[297,-0.56,0.28],[306,-0.83,0.22],[315,-0.98,0.28],[341,-1.0,0.33],[382,-0.87,0.24],[391,-0.73,0.34],[405,-0.77,0.37],[414,-0.71,0.27],[423,-0.88,0.21],[432,-1.0,0.35],[447,-0.8,0.23],[462,-0.29,0.33],[471,-0.04,0.2],[489,0.06,0.22],[504,0.53,0.3],[518,0.68,0.39],[535,0.59,0.26],[545,1.0,0.32],[586,1.0,0.23],[595,0.38,0.35],[606,-0.15,0.39],[616,-0.06,0.2],[625,-0.11,0.25],[635,-0.51,0.2],[654,-0.5,0.25],[671,-0.6,0.34],[680,-0.44,0.22],[693,-0.72,0.33],[725,-0.72,0.31],[751,-0.98,0.26],[765,-0.94,0.4],[780,-0.49,0.31],[789,-0.5,0.23],[799,-0.62,0.22],[809,-0.56,0.25],[818,-0.94,0.3],[833,-1.0,0.36],[842,-0.7,0.21],[855,-0.76,0.33]]},
  sweep: {"done":56,"glow":"01564489865555521000","pops":[[13,-0.15,0.81],[29,-1.0,0.33],[38,0.32,1.0],[47,1.0,0.32]]},
  unstable: {"done":82,"glow":"543457799659754444431000","pops":[[20,0.02,0.29],[30,0.02,0.44],[39,-0.02,1.0],[64,-0.01,1.0],[73,-0.03,0.37]]},
  vhstape: {"done":173,"glow":"787788787887878877788887875445555542100","pops":[[7,0.28,0.7],[23,0.09,0.73],[40,0.19,0.68],[50,0.18,0.61],[70,0.18,0.66],[81,0.17,0.91],[97,0.21,0.66],[114,0.25,0.67],[126,0.22,0.66],[143,0.28,0.76]]},
  waves: {"done":138,"glow":"0123334434433434555434455555421000","pops":[[26,0.04,0.47],[42,0.07,0.47],[51,0.21,0.49],[60,0.15,0.49],[69,-0.12,0.43],[78,-0.1,0.46],[89,-0.27,0.46],[98,0.22,0.36]]},
  wipe: {"done":35,"glow":"0144455555542100","pops":[[12,-0.24,0.69],[21,0.2,0.35]]}
};
// marks end

// Turns what the picture does into what is heard: slow levels, and things that happen once.
export function listen() {
  let last = null, was = null, turned = -1, go = 0, long = 0, side = 0, near = 0, glow = 0, pace = [0, 0, 0, 0, 0];
  return function hear(s) {
    const dt = clamp(s.dt || 0, 0.001, 0.1), c = s.cam, once = [];
    // how fast the picture moves past, whichever way the camera goes: toward it, along it or round it
    if (c && last) {
      const now = [Math.log(last.d / c.d), (c.x - last.x) / (c.d * 0.5), (c.y - last.y) / (c.d * 0.5), c.yaw - last.yaw, c.pitch - last.pitch].map((v) => v / dt);
      if (Math.hypot(...now) < 25) { // more is a cut, not a move
        // a camera that trembles as it follows the laser is not sweeping, so its trembling evens out first
        pace = pace.map((v, i) => v + (now[i] - v) * (1 - Math.exp(-dt / 0.14)));
        // the sway of a camera at rest is silent, a hurried one is no louder than a brisk one, and one that
        // keeps moving is heard less and less, or a long move would be a hiss
        const v = Math.hypot(...pace), want = 1 - Math.exp(-Math.pow(Math.max(0, v - 0.03) / 1.1, 1.4));
        long += (want - long) * (1 - Math.exp(-dt / 1.6));
        const heard = want * (1 - 0.65 * Math.min(1, long * 1.6));
        go += (heard - go) * (1 - Math.exp(-dt / (heard > go ? 0.12 : 0.5)));
        side += (clamp((pace[3] - pace[1]) * 0.9, -0.7, 0.7) - side) * (1 - Math.exp(-dt / 0.2));
        near += (clamp(pace[0] * 0.8, -1, 1) - near) * (1 - Math.exp(-dt / 0.15));
      }
    }
    last = c ? { x: c.x, y: c.y, d: c.d, yaw: c.yaw, pitch: c.pitch } : null;

    const m = MARKS[s.effect], f = s.frame;
    let light = s.bright;
    if (m) {
      const g = f / 6, i = clamp(Math.floor(g), 0, m.glow.length - 1), j = Math.min(i + 1, m.glow.length - 1);
      light = (+m.glow[i] + (m.glow[j] - m.glow[i]) * clamp(g - i, 0, 1)) / 9;
      if (was && was.effect === s.effect && f > was.f && f - was.f < 8) {
        for (const p of m.pops) if (p[0] > was.f && p[0] <= f) once.push({ kind: "pop", side: p[1], level: p[2] });
        if (m.done > was.f && m.done <= f) once.push({ kind: "whole" });
      }
    }
    was = m ? { effect: s.effect, f } : null;
    glow += (clamp(light || 0, 0, 1) - glow) * (1 - Math.exp(-dt / 0.5));
    if (s.turning >= 0 && (turned < 0 || s.turning < turned) && s.turning < 0.2) once.push({ kind: "turn" });
    turned = s.turning >= 0 ? s.turning : -1;
    return { go, side, near, glow, once };
  };
}

// ---- how it is made
const NOTES = [293.66, 440, 587.33, 659.26, 880, 1318.51]; // D, A, D, E, A, E: open, neither glad nor sad
function chance(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Soft noise, less of it the higher it goes, that repeats without a seam.
function air(ctx, seconds, seed) {
  const rate = ctx.sampleRate, n = Math.floor(seconds * rate), over = Math.floor(rate * 0.5), b = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const r = chance(seed + ch * 77), raw = new Float32Array(n + over), out = b.getChannelData(ch); let p = 0, q = 0, o = 0;
    for (let i = 0; i < raw.length; i++) { const w = r() * 2 - 1; p = 0.99765 * p + w * 0.099; q = 0.963 * q + w * 0.2965; o = 0.57 * o + w * 1.0527; raw[i] = (p + q + o + w * 0.1848) * 0.11; }
    for (let i = 0; i < n; i++) { const k = i < over ? i / over : 1; out[i] = raw[i] * Math.sqrt(k) + (i < over ? raw[n + i] * Math.sqrt(1 - k) : 0); }
  }
  return b;
}
// A wide dark room, for everything to be a little far away.
function room(ctx, seconds, seed) {
  const rate = ctx.sampleRate, n = Math.floor(seconds * rate), b = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const r = chance(seed + ch * 31), out = b.getChannelData(ch); let low = 0;
    for (let i = 0; i < n; i++) { const t = i / rate, k = 0.55 * Math.exp(-t * 1.1) + 0.05; low += ((r() * 2 - 1) - low) * k; out[i] = low * Math.min(1, t / 0.03) * Math.exp(-t * 2.3); }
  }
  return b;
}
// A valve letting go of a little air: a soft low knock with a breath round it.
function puff(ctx, seed) {
  const rate = ctx.sampleRate, n = Math.floor(rate * 0.26), b = ctx.createBuffer(1, n, rate), out = b.getChannelData(0), r = chance(seed);
  const tone = 210 * Math.pow(2, r() * 1.1), fall = 0.55 + r() * 0.5, body = 0.032 + r() * 0.022, breath = 0.03 + r() * 0.04; let turn = 0, a = 0, c = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, on = 1 - Math.exp(-t / 0.0025), end = Math.min(1, (n - i) / (rate * 0.02));
    turn += (2 * Math.PI * tone * (1 + fall * Math.exp(-t / 0.012))) / rate;
    a += ((r() * 2 - 1) - a) * (0.10 + 0.22 * Math.exp(-t / 0.02)); c += (a - c) * 0.02;
    out[i] = end * on * (Math.sin(turn) * Math.exp(-t / body) * 0.5 + (a - c) * (Math.exp(-t / breath) * 0.75 + Math.exp(-t / 0.09) * 0.12));
  }
  return b;
}

// The voices, playing into `to`. set() moves the steady ones, play() starts one that ends by itself.
export function voices(ctx, to, round = 9.7) {
  const r = chance(20261231), gain = (v, on) => { const g = ctx.createGain(); g.gain.value = v; g.connect(on); return g; };
  const filter = (type, f, q, on) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(on); return n; };
  const wet = ctx.createConvolver(); wet.normalize = true; wet.buffer = room(ctx, 2.8, 5); wet.connect(gain(0.9, to));
  const pan = ctx.createStereoPanner(); pan.connect(to); pan.connect(gain(0.5, wet));

  const noise = air(ctx, round, 11), puffs = Array.from({ length: 9 }, (_, i) => puff(ctx, 100 + i)), steady = [];
  const loop = (on) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(on); s.start(0, r() * round * 0.9); steady.push(s); return s; };
  // the air the camera moves through: a body that opens as it speeds up, and a thin edge above it
  const bodyGain = gain(0, pan), body = filter("bandpass", 320, 0.65, bodyGain); loop(body);
  const edgeGain = gain(0, pan), edge = filter("bandpass", 2600, 0.5, edgeGain); loop(edge);
  // the light: the same air, blown very softly across tuned glass
  const glassGain = gain(0, to); glassGain.connect(gain(1.2, wet));
  const reeds = NOTES.map((f, i) => { const level = gain(0.9 / (1 + i * 0.55), glassGain), reed = filter("bandpass", f, 55, level); return reed; });
  const breath = gain(1, reeds[0]); reeds.slice(1).forEach((n) => breath.connect(n)); loop(breath);

  const move = (param, v, when, slow) => param.setTargetAtTime(v, when, slow);
  function one(buffer, when, { level, side = 0, rate = 1, dark = 2400, far = 0.8 }) {
    const s = ctx.createBufferSource(), p = ctx.createStereoPanner(), g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = dark; f.Q.value = 0.3;
    s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = level; p.pan.value = clamp(side, -1, 1); s.connect(f).connect(g).connect(p); p.connect(to); const away = gain(far, wet); p.connect(away);
    s.onended = () => { p.disconnect(); away.disconnect(); }; s.start(when);
  }
  const any = () => puffs[Math.floor(r() * puffs.length)];
  return {
    set(h, when) {
      move(body.frequency, 240 + 520 * h.go + 160 * h.near * h.go, when, 0.08); move(bodyGain.gain, 0.5 * h.go, when, 0.06);
      move(edge.frequency, 1700 + 1900 * h.go + 500 * h.near * h.go, when, 0.08); move(edgeGain.gain, 0.085 * h.go * h.go, when, 0.06);
      move(pan.pan, h.side * 0.8, when, 0.1);
      move(glassGain.gain, 0.10 + 0.34 * h.glow + 0.12 * h.go, when, 0.25);
    },
    play(what, when) {
      if (what.kind === "pop") one(any(), when, { level: 0.05 + 0.10 * what.level, side: what.side * 0.7, rate: 0.85 + r() * 0.4, dark: 1300 + 1500 * what.level });
      else if (what.kind === "turn") { // left to right with the tiles, thick in the middle
        for (let i = 0; i < 15; i++) { const k = (i + r() * 0.8) / 15; one(any(), when + 0.1 + k * 0.72, { level: (0.04 + 0.07 * r()) * Math.sin(Math.PI * (0.12 + 0.8 * k)), side: k * 1.4 - 0.7, rate: 1 + r() * 0.7 + k * 0.15, dark: 2600, far: 0.6 }); }
      } else if (what.kind === "whole") { // two notes of the glass, rung with a breath and not a hammer
        [2, 4].forEach((n, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain(), t = when + i * 0.14; o.frequency.value = NOTES[n] * (1 + (r() - 0.5) * 0.002); g.gain.setValueAtTime(0, when); g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.011 / (1 + i), t + 0.35); g.gain.setTargetAtTime(0, t + 0.35, 0.55); o.connect(g); const away = gain(1.6, wet); g.connect(away); g.connect(to); o.onended = () => { g.disconnect(); away.disconnect(); }; o.start(t); o.stop(t + 4);
        });
      }
    },
    stop() { steady.forEach((s) => s.stop()); },
  };
}

// ---- for a web page
export const LOUD = 1.2; // all of it
export function makeSound() {
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  let ctx, out, made, hear, playing = false, wait = 0, resting = 0;
  function rest() { clearTimeout(resting); if (ctx) ctx.suspend(); }
  function fade(to, slow) { const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(to, t, slow); }
  function build() {
    if (navigator.audioSession) try { navigator.audioSession.type = "ambient"; } catch (e) { /* an older phone */ } // the silent switch counts, and the visitor's music goes on
    ctx = new Context(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination); made = voices(ctx, out);
    document.addEventListener("visibilitychange", () => { if (document.hidden) rest(); else if (playing) ctx.resume(); });
  }
  return {
    get can() { return !!Context; },
    get playing() { return playing; },
    on() { if (!Context || playing) return; if (!ctx) build(); playing = true; hear = listen(); wait = 0; clearTimeout(resting); ctx.resume(); fade(LOUD, 0.7); },
    off() { if (!playing) return; playing = false; fade(0, 0.12); resting = setTimeout(rest, 900); },
    frame(s) {
      if (!playing || ctx.state !== "running") return;
      const h = hear(s), t = ctx.currentTime; h.once.forEach((o) => made.play(o, t));
      wait -= s.dt; if (wait <= 0) { made.set(h, t); wait = 1 / 40; }
    },
  };
}
