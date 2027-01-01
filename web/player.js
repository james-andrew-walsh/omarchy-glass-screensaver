// The screensaver in a browser: Screensaver.qml's job, done with WebGL2 (sdr.js), or on a display
// that is in HDR with WebGPU (hdr.js). It draws with the same shaders (near.frag, glass.frag), recordings and running order (play.js), so a change to any shows up here too.
//   ?theme=nord  start in one theme     ?effect=laseretch  start with one effect, then the recorded order
//   ?quality=high  low, medium or high
//   ?hdr=on      HDR whatever the display says, or off to start with it turned off
//   ?at=5.2      hold still at that second     ?scale=0.5  fix the resolution
(() => {
  // Omarchy's own themes: colors.toml of each, development branch, read December 31, 2026
  const names = ["background", "red", "orange", "yellow", "green", "cyan", "blue", "magenta"];
  const THEMES = Object.entries({
    "Tokyo Night": "1a1b26 f7768e eb927b e0af68 9ece6a 449dab 7aa2f7 ad8ee6",
    "Gruvbox": "282828 ea6962 e1875c d8a657 a9b665 89b482 7daea3 d3869b",
    "Catppuccin": "1e1e2e f38ba8 f6b6ab f9e2af a6e3a1 94e2d5 89b4fa f5c2e7",
    "Hackerman": "0b0c16 50f872 50f7a3 50f7d4 4fe88f 7cf8f7 829dd4 86a7df",
    "Nord": "2e3440 bf616a d5967a ebcb8b a3be8c 88c0d0 81a1c1 b48ead",
    "Everforest": "2d353b e67e80 e09d7f dbbc7f a7c080 83c092 7fbbb3 d699b6",
    "Kanagawa": "1f1f28 c34043 c17158 c0a36e 76946a 6a9589 7e9cd8 957fb8",
    "Rosé Pine": "faf4ed b4637a cf8057 ea9d34 286983 d7827e 56949f 907aa9",
  }).map(([label, hex]) => ({ label, id: label.normalize("NFD").replace(/[^a-z ]/gi, "").toLowerCase().replace(" ", "-"), colors: Object.fromEntries(hex.split(" ").map((h, i) => [names[i], h])) }));

  const $ = (id) => document.getElementById(id), ask = new URLSearchParams(location.search), note = $("note");
  const file = (path) => window.GLASS_FILES?.[path] ?? (window.GLASS_BASE ?? "../") + path; // the one-file build carries its own
  const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const held = ask.has("at"), fixed = Number(ask.get("scale")) || 0;
  const fail = (why) => { note.textContent = why; document.body.classList.remove("idle"); };
  // ---- the recordings: the effect that is on, and the next one
  let out = null, film = { FPS, ACROSS, EFFECTS }; // `out` draws: sdr.js or hdr.js
  const shelf = new Map();
  async function picture(path) {
    const got = await fetch(file(path)); if (!got.ok) throw new Error(`${path}: ${got.status}`);
    return createImageBitmap(await got.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" }); // read off the main thread
  }
  function effectOf(turn) {
    const effect = pick(film, seed, turn), old = shelf.get(effect.name); if (old) return old;
    const rows = Math.ceil(effect.frames / ACROSS), e = { effect, rows, jobs: [], loaded: false }; shelf.set(effect.name, e);
    e.wait = Promise.all(["light", "move"].map((kind) => picture(`effects/${effect.name}-${kind}.png`))).then(([light, move]) => {
      // one of these a frame, so that getting the next effect ready does not hold up the one that is on
      e.jobs = [() => { e.light = out.texture(0, 0, light); light.close(); }, () => { e.move = out.texture(0, 0, move); move.close(); }];
      e.loaded = true;
    });
    e.wait.catch((why) => { console.error(why); e.broken = true; });
    return e;
  }
  // What the tiles throw on each other (near.frag), for this recorded frame and the next: drawn again only when the recording moves on.
  let thrown = null, thrownFor = "";
  function throwLight(e, frame, after) {
    thrown ??= [[108, 120, 0], [27, 30, 1]].map(([w, h, far]) => ({ w, h, far, to: out.texture(w, h) }));
    const now = `${turn} ${frame}`; if (now === thrownFor) return; thrownFor = now;
    for (const { w, h, far, to } of thrown) out.near({ qt_Opacity: 1, grid: [ACROSS, e.rows, e.effect.turn, FPS], far, n0: frame, n1: after }, [e.light], to, w, h);
  }
  function keepOnly(wanted) { for (const [name, e] of shelf) if (!wanted.includes(e) && (e.loaded || e.broken)) { for (const t of [e.light, e.move]) if (t) out.free(t); shelf.delete(name); } }

  // ---- what is on
  const first = Math.max(0, film.EFFECTS.findIndex((e) => e.name === ask.get("effect")));
  const seed = held || ask.has("effect") ? 0 : 1 + Math.floor(Math.random() * 9000); // 0 is the recorded order
  let turn = seed ? 0 : first, at = 0, clock = 0, playing = true; // which showing, and how many frames into it
  const asked = THEMES.findIndex((t) => t.id === ask.get("theme"));
  let mixing = asked < 0, theme = Math.max(0, asked), shown = null; // mixing: a new theme with each effect, as in the film
  function next() { turn++; at = 0; if (mixing) { theme = (theme + 1) % THEMES.length; shown = null; } mark(); }
  function inks(dt) {
    const c = THEMES[theme].colors, want = [...pick(film, seed, turn).ink, "background"].map((n) => rgb(c[n]));
    const k = shown ? 1 - Math.exp(-dt / 0.18) : 1;
    shown = want.map((w, i) => w.map((v, z) => (shown ? shown[i][z] + (v - shown[i][z]) * k : v)));
    return shown.map((v) => [...v, 1]);
  }

  // glass.frag's three levels: medium until someone picks one, and lower where the machine struggles
  const LEVELS = ["low", "medium", "high"]; let level = LEVELS.indexOf(ask.get("quality")), fewer = 0; if (level < 0) level = 1;
  const quality = () => Math.max(0, level - fewer);

  // ---- how many pixels to draw: all of the display's, up to 4K's worth. Where that can't hold 60 a second it gives up
  // pixels and then rays, by the rule in Screensaver.qml's `lower` and `pace`.
  let scale = 1, spans = [], settled = false, slowAtFirst = 0, late = 0, lateIn = -1;
  const least = () => (innerWidth / innerHeight > 2.2 ? 0.5 : 0.6); // below this the far tiles shimmer; a very wide screen has larger ones
  const place = () => `glass-settled-${out.hdr ? "hdr" : "sdr"}-${LEVELS[level]}-${Math.round(innerWidth * devicePixelRatio)}x${Math.round(innerHeight * devicePixelRatio)}`;
  function keep() { try { localStorage.setItem(place(), JSON.stringify([scale, fewer])); } catch { /* not allowed here */ } }
  function size() {
    const w = innerWidth * devicePixelRatio, h = innerHeight * devicePixelRatio, k = fixed || Math.min(1, Math.sqrt(8.3e6 / (w * h))) * scale, W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), c = out.canvas;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    return [W, H];
  }
  // It starts where it settled last time on this display, and now and then a little higher, in case the card was only busy.
  function again() {
    scale = 1; fewer = 0; spans = []; settled = false; slowAtFirst = 0; late = 0;
    try { const [last, less] = JSON.parse(localStorage.getItem(place()) ?? "[1,0]"); if (last >= 0.5 && last <= 1) scale = Math.max(least(), Math.min(1, last + (last < 1 && Math.random() < 0.2 ? 0.05 : 0))); if (less > 0) fewer = Math.min(level, less); } catch { /* nothing kept */ }
  }
  function lower(to) {
    spans = []; late = 0;
    if (scale > least()) scale = Math.max(least(), Math.round(to * 20) / 20);
    else if (level > fewer) { fewer++; scale = Math.min(1, least() + 0.25); } // fewer rays leave room for more pixels
    else return false;
    keep(); return true;
  }
  function pace(ms) {
    if (settled || fixed || held || clock < 1) return;
    if (lateIn !== turn) { lateIn = turn; late = 0; }
    spans.push(ms); const all = spans.reduce((a, b) => a + b);
    // a few late frames among good ones; when most are late, the average below decides
    if (ms > 25 && ++late > 2 && spans.filter((s) => s > 25).length < spans.length / 3) { lower(scale - 0.05); return; }
    if (spans.length < 42 && (all < 700 || spans.length < 6)) return;
    const each = (all - Math.max(...spans)) / (spans.length - 1); spans = []; // one late frame is not a trend
    if (each < 17.4) return;
    slowAtFirst ||= each;
    if (lower(Math.min(scale - 0.05, scale * Math.max(0.7, Math.sqrt(16 / each) * 0.96)))) return;
    settled = true; // nothing left to give up. If none of it helped, the limit is elsewhere, as in a browser held to 30
    if (slowAtFirst > 24 && each > slowAtFirst * 0.93) { scale = 1; fewer = 0; keep(); }
  }

  function draw(e, dt) {
    const effect = e.effect, frame = Math.floor(at), after = Math.min(frame + 1, effect.frames - 1), s = shot(film, seed, turn, at, clock), [ink1, ink2, ink3, back] = inks(dt), [W, H] = size();
    throwLight(e, frame, after);
    out.glass({
      qt_Opacity: 1, ink1, ink2, ink3, back,
      eye: [...s.eye, 0.249328 * fit(W / H, s.far)], axisX: [...s.right, W / H], axisY: [...s.up, s.far], axisZ: [...s.ahead, s.lens],
      cell: [frame % ACROSS, Math.floor(frame / ACROSS), ACROSS, e.rows], cell2: [after % ACROSS, Math.floor(after / ACROSS), at - frame, 0],
      expo: s.expo, turning: frame < effect.turn ? -1 : (at - effect.turn) / FPS, tall: H, clock: clock % 1000, quality: quality(), headroom: out.hdr && hdrOn ? HEADROOM : 0, white: 1,
    }, [e.light, thrown[0].to, thrown[1].to, e.move]);
    if (playing) sound.frame({ dt, cam: s.cam, turning: frame < effect.turn ? -1 : (at - effect.turn) / FPS, effect: effect.name, frame: at });
  }

  // ---- the sound: off until the button is pressed, in every visit
  const sound = window.makeSound(), speaker = $("sound"); speaker.hidden = !sound.can;
  function hush() { if (sound.playing) sound.off(); else sound.on(); speaker.setAttribute("aria-pressed", String(sound.playing)); }
  speaker.onclick = hush;

  let was = 0, dirty = true, run = 0, misses = 0;
  function tick(time, mine) {
    if (mine !== run) return; requestAnimationFrame((t) => tick(t, mine));
    const ms = time - was, dt = Math.min(ms, 100) / 1000; was = time;
    try {
      let e = effectOf(turn);
      if (e.broken) { shelf.delete(e.effect.name); if (++misses > 3) throw new Error("recordings do not load"); next(); return; }
      if (playing && e.move && !dirty) {
        if (ms < 1000) pace(ms); else spans = []; // longer than that, it was asleep
        clock += dt; at += dt * FPS; if (at >= e.effect.frames) { next(); e = effectOf(turn); }
      }
      if (!e.move) { e.jobs.shift()?.(); return; } // the last picture stays up meanwhile
      const upcoming = effectOf(turn + 1); keepOnly([e, upcoming]);
      upcoming.jobs.shift()?.();
      if (!playing && !dirty) return;
      draw(e, playing ? dt : 1); dirty = false; misses = 0;
      const c = out.canvas; if (c.dataset.drawn !== e.effect.name) { c.dataset.drawn = $("name").textContent = e.effect.name; note.textContent = ""; document.querySelectorAll("canvas").forEach((o) => { if (o !== c) o.remove(); }); }
    } catch (why) { run++; console.error(why); fail("The glass could not be drawn on this machine."); }
  }

  // ---- the controls
  const row = $("themes"), buttons = [];
  function mark() { buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i ? !mixing && i - 1 === theme : mixing))); }
  function choose(i) { mixing = i < 0; if (i >= 0) theme = i; dirty = true; mark(); buttons[i + 1].scrollIntoView({ block: "nearest", inline: "nearest" }); }
  [null, ...THEMES].forEach((t, i) => {
    const b = document.createElement("button"); b.type = "button"; b.onclick = () => choose(i - 1);
    if (t) { const s = document.createElement("span"); s.className = "swatch"; s.style.background = `#${t.colors.background}`; for (const n of ["red", "green", "blue"]) { const c = document.createElement("i"); c.style.background = `#${t.colors[n]}`; s.append(c); } b.append(s); }
    b.append(t ? t.label : "All themes"); row.append(b); buttons.push(b);
  });
  function setPlaying(on) { playing = on; $("play").textContent = on ? "Pause" : "Play"; dirty = true; }
  function name() { $("quality").textContent = `Quality: ${LEVELS[level]}`; }
  $("quality").onclick = () => { level = (level + 1) % 3; again(); dirty = true; name(); }; name();
  const skip = () => { next(); dirty = true; };
  const root = document.documentElement, full = () => { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen?.().catch(() => {}); };
  $("play").onclick = () => setPlaying(!playing); $("skip").onclick = skip; $("full").onclick = full; $("full").hidden = !root.requestFullscreen;
  let idle; function wake() { document.body.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add("idle"), 3000); }
  for (const kind of ["pointermove", "pointerdown", "keydown"]) addEventListener(kind, wake);
  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowRight") choose(mixing ? 0 : (theme + 1) % THEMES.length); else if (e.key === "ArrowLeft") choose(mixing ? THEMES.length - 1 : (theme + THEMES.length - 1) % THEMES.length);
    else if (e.key === "f") full(); else if (e.key === "n") skip(); else if (e.key === "m") hush(); else if (e.key === "h" && hdrWanted()) flipHdr(); else if (e.key === " " && e.target.tagName !== "BUTTON") setPlaying(!playing); else return;
    e.preventDefault();
  });
  addEventListener("resize", () => { dirty = true; again(); });
  mark(); wake();

  // HDR follows the display: it comes on when the page is on a screen in HDR, and goes when it is not.
  // Turned off by hand, the same canvas gets the SDR picture, so the change is instant and the show goes on.
  const range = matchMedia("(dynamic-range: high)"), forced = ask.has("hdr"), HEADROOM = 8; // times white
  let hdrOn = ask.get("hdr") !== "off", hdrWorks = true, losses = 0;
  const hdrWanted = () => hdrWorks && (forced || range.matches);
  function light() { const b = $("hdr"); b.hidden = !hdrWanted(); b.textContent = hdrOn ? "HDR: on" : "HDR: off"; b.setAttribute("aria-pressed", hdrOn); dirty = true; }
  const flipHdr = () => { hdrOn = !hdrOn; light(); }; $("hdr").onclick = flipHdr;
  range.addEventListener("change", () => { if (!forced) start(); });

  // Begins again on a new canvas, since one canvas can't change between WebGL and WebGPU. The old one stays up until the new one has drawn.
  async function start() {
    const mine = ++run, canvas = $("glass").cloneNode(); delete canvas.dataset.drawn;
    const lost = () => { if (mine !== run) return; run++; if (++losses > 3) return fail("The graphics card stopped drawing. Reload the page to try again."); setTimeout(start, 700); };
    try {
      let next = null;
      if (hdrWanted()) { next = await window.glassHDR(canvas, lost).catch((why) => { console.warn("No HDR:", why); return null; }); if (!next) hdrWorks = false; }
      if (!next) {
        const [a, b] = await Promise.all(["near.frag", "glass.frag"].map(async (p) => window.GLASS_FILES?.[p] ?? (await fetch(file(p))).text()));
        next = window.glassSDR(hdrWorks ? canvas : canvas.cloneNode(), lost, a, b, held);
        if (!next) return fail("This browser can't draw the glass. It needs WebGL2, with graphics acceleration turned on.");
      }
      if (mine !== run) return next.end();
      out?.end(); out = next; shelf.clear(); thrown = null; thrownFor = ""; film = { FPS, ACROSS, EFFECTS: EFFECTS.filter((e) => Math.ceil(e.frames / ACROSS) * 60 <= out.most) };
      $("glass").before(out.canvas); document.querySelectorAll("canvas").forEach((c) => { if (c !== out.canvas) c.removeAttribute("id"); });
      again(); light(); dirty = true; requestAnimationFrame((t) => tick(t, mine));
    } catch (e) { console.error(e); fail("The glass could not be loaded."); }
  }
  if (held) { at = Math.min(Number(ask.get("at")) * FPS, film.EFFECTS[first].frames - 1.001); clock = at / FPS; setPlaying(false); }
  else if (matchMedia("(prefers-reduced-motion: reduce)").matches) { at = pick(film, seed, turn).turn - 2; setPlaying(false); } // the finished logo, still
  start();
})();
