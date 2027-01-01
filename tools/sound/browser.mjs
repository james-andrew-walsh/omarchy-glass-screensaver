// A browser with this repo's scripts loaded, for its audio engine. Needs Playwright.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
export async function browser() {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const server = http.createServer((q, a) => {
    const at = decodeURIComponent(new URL(q.url, "http://x").pathname);
    if (at === "/") return a.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><script src="/effects/film.js"></script><script src="/play.js"></script>');
    try { const body = fs.readFileSync(path.join(root, path.normalize(at))); a.writeHead(200, { "content-type": /js$/.test(at) ? "text/javascript" : "application/octet-stream" }).end(body); } catch { a.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const b = await chromium.launch(), page = await b.newPage(); page.on("pageerror", (e) => console.error(e)); page.on("console", (m) => m.type() === "error" && console.error(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  return { page, done: async () => { await b.close(); server.close(); } };
}
export function wav(pcm, channels, rate) {
  const h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * channels * 2, 28); h.writeUInt16LE(channels * 2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
