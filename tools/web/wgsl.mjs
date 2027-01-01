// Turns the shaders into WGSL, WebGPU's language, for the web version's HDR path, and writes web/wgsl.js.
// Run it after changing near.frag or glass.frag; build.mjs stops if it is out of date.
//   cargo install naga-cli        once
//   node tools/web/wgsl.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
export const stamp = () => crypto.createHash("sha256").update(["near.frag", "glass.frag"].map((p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r/g, "")).join("\0")).digest("hex").slice(0, 16);

// where each uniform lies in the block, by the std140 rules
function layout(src) {
  const body = src.replace(/\/\/.*$/gm, "").match(/layout\(std140[^{]*\{([^}]*)\}/)[1], sizes = { mat4: [64, 16], vec4: [16, 16], float: [4, 4] }, places = {}; let at = 0;
  for (const line of body.split(";").map((s) => s.trim()).filter(Boolean)) {
    const [, kind, names] = line.match(/^(\w+)\s+([\s\S]+)$/); if (!sizes[kind]) throw new Error(`no size known for ${kind}`);
    for (const name of names.split(",")) { const [size, align] = sizes[kind]; at = Math.ceil(at / align) * align; places[name.trim()] = at / 4; at += size; }
  }
  return { places, size: Math.ceil(at / 16) * 16 };
}
function wgsl(name) {
  const src = fs.readFileSync(path.join(root, name), "utf8"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "glass-"));
  // WebGPU keeps pictures and the way they are read apart, and wants the level named inside branches
  let glsl = src.replace(/\/\/.*$/gm, "").replace("#version 440", "#version 450\nlayout(set = 0, binding = 9) uniform sampler reader;")
    .replace(/layout\(std140, binding = (\d+)\)/, "layout(std140, set = 0, binding = $1)").replace(/layout\(binding = (\d+)\) uniform sampler2D/g, "layout(set = 0, binding = $1) uniform texture2D")
    .replace(/\bsampler2D (\w+),/g, "texture2D $1,").replace(/\btexture\((\w+), /g, "TEX($1, ");
  // texture(t, uv) becomes textureLod(sampler2D(t, reader), uv, 0.0): find where each call ends
  for (let i; (i = glsl.indexOf("TEX(")) >= 0;) {
    let depth = 0, j = i + 3; do { if (glsl[j] === "(") depth++; if (glsl[j] === ")") depth--; j++; } while (depth);
    const inside = glsl.slice(i + 4, j - 1), comma = inside.indexOf(",");
    glsl = `${glsl.slice(0, i)}textureLod(sampler2D(${inside.slice(0, comma)}, reader), ${inside.slice(comma + 1).trim()}, 0.0)${glsl.slice(j)}`;
  }
  // The HDR ending gives linear light, by a power of 2.2. A web canvas takes it encoded, so the same power takes it back:
  // what SDR can show then has the very values it has in SDR, and the rest goes on above 1.
  if (/\bheadroom\b/.test(glsl)) glsl = `${glsl.replace("void main()", "void shade()")}\nvoid main() { shade(); fragColor = vec4(headroom > 0.0 ? pow(max(fragColor.rgb, vec3(0.0)), vec3(1.0 / 2.2)) : clamp(fragColor.rgb, 0.0, 1.0), 1.0); }\n`;
  const a = path.join(dir, "in.frag"), b = path.join(dir, "out.wgsl"); fs.writeFileSync(a, glsl);
  execFileSync(process.env.NAGA ?? "naga", ["--input-kind", "glsl", "--shader-stage", "frag", a, b], { stdio: "inherit" });
  const code = fs.readFileSync(b, "utf8"); fs.rmSync(dir, { recursive: true });
  return { code, ...layout(src) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = { stamp: stamp(), near: wgsl("near.frag"), glass: wgsl("glass.frag") };
  fs.writeFileSync(path.join(root, "web/wgsl.js"), `// Written by tools/web/wgsl.mjs from near.frag and glass.frag. Do not edit.\nwindow.GLASS_WGSL = ${JSON.stringify(out)};\n`);
  console.log("web/wgsl.js", out.stamp, out.glass.code.length, "characters of glass");
}
