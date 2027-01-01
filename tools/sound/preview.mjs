// Plays the sound over the first effects in the recorded order, faster than life, into a WAV: to hear it
// beside a film of the glass, and to measure it.   node tools/sound/preview.mjs out.wav [seconds]
import fs from "node:fs";
import { browser, wav } from "./browser.mjs";

const [out = "preview.wav", seconds = "43.3"] = process.argv.slice(2);
const { page, done } = await browser();
const made = await page.evaluate(async (seconds) => {
  const { listen, voices, LOUD } = await import("/sound.mjs"), film = { FPS, ACROSS, EFFECTS }, ctx = new OfflineAudioContext(2, seconds * 48000, 48000), all = ctx.createGain(); all.gain.value = LOUD; all.connect(ctx.destination);
  const made = voices(ctx, all), hear = listen(), heard = []; let turn = 0, at = 0, wait = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const e = pick(film, 0, turn), s = shot(film, 0, turn, at, t), h = hear({ dt: 1 / 60, cam: s.cam, turning: at < e.turn ? -1 : (at - e.turn) / FPS, effect: e.name, frame: at });
    for (const o of h.once) { made.play(o, t); heard.push([+t.toFixed(2), o.kind]); }
    if ((wait -= 1 / 60) <= 0) { made.set(h, t); wait = 1 / 40; heard.push([+t.toFixed(2), +h.go.toFixed(2)]); }
    if ((at += FPS / 60) >= e.frames) { at = 0; turn++; }
  }
  const b = await ctx.startRendering(); let bin = ""; const L = b.getChannelData(0), R = b.getChannelData(1), i16 = new Int16Array(L.length * 2);
  for (let i = 0; i < L.length; i++) { i16[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; i16[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  const u = new Uint8Array(i16.buffer); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768));
  return { pcm: btoa(bin), heard };
}, Number(seconds));
await done();
fs.writeFileSync(out, wav(Buffer.from(made.pcm, "base64"), 2, 48000));
const once = made.heard.filter((h) => typeof h[1] === "string"), go = made.heard.filter((h) => typeof h[1] === "number").map((h) => h[1]);
console.log(out, "pops", once.filter((o) => o[1] === "pop").length, "turns", once.filter((o) => o[1] === "turn").map((o) => o[0]).join(" "), "whole", once.filter((o) => o[1] === "whole").map((o) => o[0]).join(" "));
console.log("camera air each second:", go.filter((_, i) => i % 40 === 0).join(" "));
