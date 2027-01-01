// Runs one ttfx effect over a text file and writes every tick's characters to a file, so the
// renderer can draw them at whatever pace it likes. The engine is the site's own ttfx.wasm.
//   node dump.mjs "<effect and its options>" <text file> <columns> <rows> <seed> <out.bin> [most ticks]
// Out: for each tick a count, then per character: column, row, sub-cell x, sub-cell y (up), symbol, rgb, layer, id.
import fs from "node:fs";
import { loadEffects, newEngine } from "../ttfx/ttfx.js";
const [,, command, file, cols, rows, seed, out, most = 6000] = process.argv;
await loadEffects(fs.readFileSync(new URL("../ttfx/ttfx.wasm", import.meta.url)));
const e = newEngine(), text = fs.readFileSync(file, "utf8").replace(/\n+$/, "");
const bytes = new TextEncoder().encode(`${command.replace(/^(\S+)/, "--anchor-text c $1")}\n${text}`);
new Uint8Array(e.memory.buffer, e.input(bytes.length), bytes.length).set(bytes);
if (e.start(+seed, 120, +cols, +rows)) throw new Error(`ttfx refused: ${command}`);
const parts = []; let ticks = 0, n;
while (ticks < +most && (n = e.step()) >= 0) {
  const head = Buffer.alloc(4); head.writeUInt32LE(n);
  parts.push(head, Buffer.from(new Uint8Array(e.memory.buffer, e.cells(), n * 32))); ticks++;
}
fs.writeFileSync(out, Buffer.concat(parts));
const seen = {}; for (const p of parts) if (p.length > 4) for (let i = 16; i < p.length; i += 32) { const c = String.fromCodePoint(p.readUInt32LE(i)); seen[c] = (seen[c] ?? 0) + 1; }
console.log(command.split(" ")[0].padEnd(16), "ticks", String(ticks).padEnd(6), Object.entries(seen).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([c]) => c).join(""));
