// Packs the web version, in one of two shapes.
//   node tools/web/build.mjs           web/dist/glass.html, one page that needs nothing else: to open from disk
//   node tools/web/build.mjs --site    web/dist/site/, for a website: each effect is fetched when it is due
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stamp } from "./wgsl.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url)), dist = path.join(root, "web/dist"), site = process.argv.includes("--site");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8"), film = read("effects/film.js"), shaders = ["near.frag", "glass.frag"];
const effects = new Function(`${film}; return EFFECTS;`)(), pictures = effects.flatMap(({ name }) => ["light", "move"].map((kind) => `effects/${name}-${kind}.png`));
const inline = (js) => `<script>\n${js.replaceAll("</script", "<\\/script")}\n</script>`;
const swap = (page, tag, js) => { if (!page.includes(tag)) throw new Error(`web/index.html has no ${tag}`); return page.replace(tag, () => inline(js)); };
const files = Object.fromEntries(shaders.map((p) => [p, read(p)]));
if (!site) for (const p of pictures) files[p] = `data:image/png;base64,${fs.readFileSync(path.join(root, p)).toString("base64")}`;
let page = swap(read("web/index.html"), '<script src="../effects/film.js"></script>', `${film}\nwindow.GLASS_BASE = ""; window.GLASS_FILES = ${JSON.stringify(files)};`);
page = swap(page, '<script src="../play.js"></script>', read("play.js"));
page = swap(page, page.match(/<script type="module">.*?<\/script>/)?.[0], `(() => {\n${read("sound.mjs").replace(/^export /gm, "")}\nwindow.makeSound = makeSound;\n})();`);
if (!read("web/wgsl.js").includes(stamp())) throw new Error("near.frag or glass.frag has changed: run node tools/web/wgsl.mjs first");
for (const p of ["sdr.js", "wgsl.js", "hdr.js"]) page = swap(page, `<script src="${p}"></script>`, read(`web/${p}`));
page = swap(page, '<script src="player.js" defer></script>', read("web/player.js"));
const out = site ? path.join(dist, "site/index.html") : path.join(dist, "glass.html");
fs.mkdirSync(site ? path.join(dist, "site/effects") : dist, { recursive: true });
if (site) for (const p of pictures) fs.copyFileSync(path.join(root, p), path.join(dist, "site", p));
fs.writeFileSync(out, page);
console.log(out, (page.length / 1e6).toFixed(1), "MB,", effects.length, "effects");
