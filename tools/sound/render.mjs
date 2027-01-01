// Makes the files Sound.qml plays, in sound/, from the voices in sound.mjs.   node tools/sound/render.mjs
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { browser, wav } from "./browser.mjs";

const to = fileURLToPath(new URL("../../sound/", import.meta.url)), LOOP = 5, still = { go: 0, side: 0, near: 0, glow: 0 };
const jobs = {
  air: { set: { ...still, go: 1 }, less: still, loop: true }, glass: { set: { ...still, glow: 1 }, loop: true },
  turn: { play: { kind: "turn" }, long: 2.6 }, whole: { play: { kind: "whole" }, long: 4.5 },
  ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`pop${i}`, { play: { kind: "pop", side: (i - 2) * 0.35, level: 1 }, skip: i, long: 1.3 }])),
};
const { page, done } = await browser(), levels = {};
fs.mkdirSync(to, { recursive: true });
for (const [name, job] of Object.entries(jobs)) {
  const { pcm, peak } = await page.evaluate(async ([job, LOOP]) => {
    const { voices, LOUD } = await import("/sound.mjs"), rate = 48000, from = job.loop ? LOOP : 0.05, long = job.loop ? LOOP : job.long;
    // a render of one state of the steady voices, or one sound with the steady ones held at nothing
    async function take(set, play) {
      const ctx = new OfflineAudioContext(2, Math.round((from + long) * rate), rate), all = ctx.createGain(); all.gain.value = LOUD; all.connect(ctx.destination);
      const v = voices(ctx, all, LOOP); if (set) v.set(set, 0); for (let i = 0; i < (job.skip ?? 0); i++) v.play({ ...play, level: 0 }, 99); if (play) v.play(play, from);
      const b = await ctx.startRendering(); return [0, 1].map((c) => b.getChannelData(c).subarray(Math.round(from * rate)));
    }
    const a = await take(job.set, job.play); if (job.less) { const b = await take(job.less); a.forEach((c, i) => c.forEach((v, n) => (c[n] = v - b[i][n]))); }
    if (!job.loop) a.forEach((c) => { for (let i = 0; i < 9600; i++) c[c.length - 1 - i] *= i / 9600; });
    let peak = 0; a.forEach((c) => c.forEach((v) => (peak = Math.max(peak, Math.abs(v)))));
    const i16 = new Int16Array(a[0].length * 2); a[0].forEach((v, i) => { i16[2 * i] = (v / peak) * 29000; i16[2 * i + 1] = (a[1][i] / peak) * 29000; });
    const u = new Uint8Array(i16.buffer); let bin = ""; for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768)); return { pcm: btoa(bin), peak };
  }, [job, LOOP]);
  fs.writeFileSync(`${to}${name}.wav`, wav(Buffer.from(pcm, "base64"), 2, 48000));
  const kind = name.replace(/\d/, ""); levels[kind] = Math.max(levels[kind] ?? 0, +((peak * 32767) / 29000).toFixed(4));
}
await done();
fs.writeFileSync(`${to}levels.js`, `// Written by tools/sound/render.mjs: how loud each file is played, so that it matches the web.\nvar LEVELS = ${JSON.stringify(levels)};\n`);
console.log(levels);
