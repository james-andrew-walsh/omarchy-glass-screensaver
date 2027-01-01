#version 440
// A wall of lit glass tiles on a picture tube, drawn live. One ray a pixel finds the tile it meets;
// how brightly every tile burns is read from recordings (tools/record/record.mjs), and what its
// neighbors throw on it from near.frag. The look is the demo film's (tools/film/render.cpp), which follows
// Organon's tiles (organon-render/src/cube.wgsl and fx.wgsl, MIT or Apache-2.0). Where the film
// casts many rays for smooth edges and focus, this one asks how nearly the ray missed.
layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;
layout(std140, binding = 0) uniform buf {
  mat4 qt_Matrix;
  float qt_Opacity;
  vec4 ink1, ink2, ink3; // the theme's colors the recording stands for
  vec4 back;             // the theme's background
  vec4 eye;              // where the camera is; w: tan of half its height of view
  vec4 axisX, axisY, axisZ; // its axes; axisX.w: aspect, axisY.w: distance in focus, axisZ.w: how wide the lens
  vec4 cell;             // this frame in the recording: column, row, and how many of each
  vec4 cell2;            // the next frame: column, row, and how far on toward it we are
  float expo;
  float turning;         // seconds since the tiles started to turn over, or below 0
  float tall;            // the picture's height in pixels
  float clock;
  float headroom;        // how many times brighter than SDR white it may get, on a window that takes linear light. 0: SDR
  float white;           // the value that looks like the desktop's white there. Only for HDR
  float quality;         // 0: one ray a pixel. 1: two from far off. 2: also four where it is out of focus
};
layout(binding = 1) uniform sampler2D tLight;
layout(binding = 2) uniform sampler2D tSpill;
layout(binding = 3) uniform sampler2D tWide;
layout(binding = 4) uniform sampler2D tMove;

const vec2 WALL = vec2(108.0, 60.0);
const float HW = 0.45, HD = 0.21, RAD = 0.10, BOW = 0.060;
const vec3 LUM = vec3(0.30, 0.55, 0.15);
vec3 lit1, lit2, lit3, tint; // the theme's colors as light, worked out once a pixel: it is asked for a dozen times

// Hash without Sine, by Dave Hoskins (MIT)
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }

// ---- the recording. `p` is in tiles from the top left, a tile's middle at .5
vec2 place(vec2 p, float edge) { return (cell.xy + clamp(p, vec2(edge), WALL - edge) / WALL) / cell.zw; }
// it was recorded at 30 frames a second; between two of them, some of each
// the same for what near.frag drew: this frame above, the next one below
vec4 near(sampler2D t, vec2 p, float edge) { vec2 u = clamp(p, vec2(edge), WALL - edge) / WALL; return mix(texture(t, vec2(u.x, u.y * 0.5)), texture(t, vec2(u.x, u.y * 0.5 + 0.5)), cell2.z); }
vec4 between(sampler2D t, vec2 p, float edge) { vec2 u = clamp(p, vec2(edge), WALL - edge) / WALL; return mix(texture(t, (cell.xy + u) / cell.zw), texture(t, (cell2.xy + u) / cell.zw), cell2.z); }
float within(vec2 p) { vec2 q = smoothstep(vec2(-1.0), vec2(0.5), p) * smoothstep(vec2(-1.0), vec2(0.5), WALL - p); return q.x * q.y; }
vec3 rich(vec3 c) { float g = dot(c, LUM); return max(vec3(0.0), g + (c - g) * 1.55); } // a palette made for flat pixels, a little deeper as light
// what all three amounts have in common is white
vec3 light(vec2 p) { vec3 a = between(tLight, p, 0.5).rgb; float w = min(a.r, min(a.g, a.b)); a -= w; return rich(pow(ink1.rgb * a.r + ink2.rgb * a.g + ink3.rgb * a.b + w, vec3(2.2))); }
vec3 share(vec3 a) { a *= a; float w = min(a.r, min(a.g, a.b)); a -= w; return w + a.r * lit1 + a.g * lit2 + a.b * lit3; }
vec3 spill(vec2 p) { return rich(share(near(tSpill, p, 0.5).rgb)) * within(p); }
vec3 wide(vec2 p) { return rich(share(near(tWide, p, 2.0).rgb)) * within(p); }

float turn(vec2 id) {
  if (turning < 0.0) return 0.0;
  float a = clamp((turning - (id.x / WALL.x * 0.78 + id.y / WALL.y * 0.22) * 0.62) / 0.42, 0.0, 1.0);
  return a * a * a * (a * (6.0 * a - 15.0) + 10.0) * 3.14159265;
}

// where a ray meets a rounded block round the origin (after Inigo Quilez, MIT), or -1
float block(vec3 ro, vec3 rd, vec3 size, float rad) {
  vec3 m = 1.0 / rd, n = m * ro, k = abs(m) * (size + rad), t1 = -n - k, t2 = -n + k;
  float tN = max(max(t1.x, t1.y), t1.z), tF = min(min(t2.x, t2.y), t2.z);
  if (tN > tF || tF < 0.0) return -1.0;
  vec3 p = ro + tN * rd, s = vec3(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0, p.z < 0.0 ? -1.0 : 1.0);
  ro *= s; rd *= s; p = p * s - size;
  if (min(min(max(p.x, p.y), max(p.y, p.z)), max(p.z, p.x)) < 0.0) return tN;
  vec3 oc = ro - size, dd = rd * rd, oo = oc * oc, od = oc * rd; float ra2 = rad * rad, t = 1e20;
  { float b = od.x + od.y + od.z, c = oo.x + oo.y + oo.z - ra2, h = b * b - c; if (h > 0.0) t = -b - sqrt(h); }
  { float a = dd.y + dd.z, b = od.y + od.z, c = oo.y + oo.z - ra2, h = b * b - a * c; if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && ro.x + rd.x * h < size.x) t = h; } }
  { float a = dd.z + dd.x, b = od.z + od.x, c = oo.z + oo.x - ra2, h = b * b - a * c; if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && ro.y + rd.y * h < size.y) t = h; } }
  { float a = dd.x + dd.y, b = od.x + od.y, c = oo.x + oo.y - ra2, h = b * b - a * c; if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && ro.z + rd.z * h < size.z) t = h; } }
  return t > 1e19 ? -1.0 : t;
}

// the room the glass gives back: near dark, a tall cool window up on the left, a warm strip low on the right
vec3 room(vec3 d) {
  vec3 c = mix(vec3(0.004, 0.006, 0.010), vec3(0.012, 0.017, 0.028), smoothstep(-0.4, 0.9, d.y));
  if (d.z > 0.05) {
    vec2 q = d.xy / d.z, w = (q - vec2(-0.95, 0.72)) / vec2(0.42, 0.50), s = (q - vec2(1.25, -0.45)) / vec2(0.22, 1.1);
    c += vec3(0.50, 0.74, 1.15) * (1.0 - smoothstep(0.72, 1.10, max(abs(w.x), abs(w.y)))) * (0.35 + 0.65 * smoothstep(0.05, 0.14, abs(w.x - 0.05)));
    c += vec3(1.25, 0.62, 0.26) * exp(-dot(s, s)) * 0.8;
  }
  return c;
}
float glint(vec3 L, vec3 n, vec3 v) { return pow(clamp(dot(n, normalize(L - v)), 0.0, 1.0), 70.0); }

// p, n and d as the tile sees them; cs is how it is turned; soft is how far out of focus, in tiles
vec3 glass(vec3 p, vec3 n, vec3 d, vec2 id, vec2 cs, float px, float soft) {
  float blur = clamp(soft * 3.0, 0.0, 1.0);
  vec3 E = mix(light(id + 0.5), light(id + 0.5 + vec2(p.x, -p.y)), blur * 0.7);
  vec3 nb = n.z > 0.9 ? normalize(n + vec3(0.16 * p.xy, 0.0)) : n; // the face is a little domed
  float v = clamp(-dot(nb, d), 0.02, 1.0), fr = 0.04 + 0.96 * pow(1.0 - v, 5.0);
  // through the glass: bent at the surface, down to the phosphor, folding at the sides
  float eta = 1.0 / 1.5, k = 1.0 - eta * eta * (1.0 - v * v); vec3 r = d * eta + nb * (eta * v - sqrt(k)), sum = vec3(0.0);
  if (r.z < -0.05) {
    vec2 q = p.xy + r.xy * (p.z + HD) / -r.z, over = step(vec2(HW), abs(q));
    q = mix(q, sign(q) * 2.0 * HW - q, over); float bounce = mix(1.0, 0.72, over.x) * mix(1.0, 0.72, over.y);
    vec2 u = clamp(q / HW, -1.0, 1.0), a = u * u; float fs = min(dot(a, a), 1.0), core = exp(-(a.x + a.y) * 2.6);
    float fine = clamp((0.030 - px - soft * 0.12) / 0.018, 0.0, 1.0);
    vec3 mask = 1.0 + 0.30 * fine * cos(6.28318 * (u.x * 1.5 + vec3(0.0, -0.3333, 0.3333)));
    sum += (E * mix((0.20 + 0.80 * (1.0 - fs) * (1.0 - fs)) * 0.72 + core * 0.85, 0.78, blur * 0.7) + dot(E, vec3(0.333)) * core * 0.22) * mask * (1.0 + 0.24 * fine * cos(u.y * 10.9956)) * bounce * 2.5 * (1.0 - fr);
  }
  float rise = smoothstep(-HD, HD, p.z), edge = 1.0 - smoothstep(0.80, 0.98, n.z); edge *= 1.0 - 0.6 * blur; // light the glass carries out at the bevels
  sum += E * (0.16 + 0.50 * edge * rise) * 1.5;
  // from the neighbors: each one's light lands on the side that faces it
  vec3 nw = vec3(n.x * cs.x + n.z * cs.y, n.y, n.z * cs.x - n.x * cs.y); vec2 at = id + 0.5 + vec2(p.x, -p.y);
  vec3 here = spill(at), side = nw.x * (spill(at + vec2(0.7, 0.0)) - spill(at - vec2(0.7, 0.0))) + nw.y * (spill(at - vec2(0.0, 0.7)) - spill(at + vec2(0.0, 0.7)));
  sum += (here * (0.22 + 0.18 * nw.z) + max(side, 0.0) * 2.6 + max(-side, 0.0) * 0.5) * 1.05 * (1.0 - 0.8 * min(1.0, dot(E, vec3(0.6))));
  // the clear coat: the room off the face, the neighbors' light off the bevels
  vec3 q = d + nb * 2.0 * v, qw = vec3(q.x * cs.x + q.z * cs.y, q.y, q.z * cs.x - q.x * cs.y), dw = vec3(d.x * cs.x + d.z * cs.y, d.y, d.z * cs.x - d.x * cs.y);
  sum += (room(normalize(qw)) + (wide(at + vec2(qw.x, -qw.y) * 5.0) * 1.6 + spill(at + vec2(qw.x, -qw.y) * 1.4) * 3.2) * clamp(1.0 - qw.z * 1.3, 0.0, 1.0)) * fr * 1.25;
  // two lamps in the room, cool from above and warm from low on the right, caught by the bevels
  sum += vec3(0.42, 0.62, 1.0) * (glint(vec3(-0.40, 0.82, 0.40), nw, dw) * 0.34 + 0.030 * clamp(dot(nw, vec3(-0.4, 0.82, 0.1)), 0.0, 1.0));
  sum += vec3(1.0, 0.55, 0.26) * (glint(vec3(0.90, -0.30, 0.32), nw, dw) * 0.22 + 0.022 * clamp(0.9 * nw.x - 0.3 * nw.y, 0.0, 1.0));
  // an unlit block is smoked glass, with a trace of the theme's background in it
  return sum + (0.004 + tint * 0.35) * (0.35 + 0.65 * clamp(dot(nw, vec3(-0.35, 0.55, 0.75)), 0.0, 1.0)) * (0.6 + 0.4 * rise);
}

vec3 plate(vec2 p) {
  vec2 at = vec2(p.x, -p.y) + WALL * 0.5, c = abs(fract(at) - 0.5);
  float brush = noise(p * vec2(0.5, 26.0)) * 0.6 + noise(p * vec2(2.0, 70.0)) * 0.4;
  return spill(at) * (0.10 + 0.45 * brush) * smoothstep(0.40, 0.50, max(c.x, c.y)) * 0.8 + vec3(0.0015, 0.002, 0.0028);
}

bool plain; // whether the last ray met the flat middle of a tile, where a second look would see the same
// `lens` is how wide a lens this one ray has to stand for
vec3 wall(vec3 o, vec3 d, float pxAng, float lens) {
  float t0 = (1.32 - o.z) / d.z, far = (-0.02 - o.z) / d.z - t0; vec3 p = o + d * t0;
  vec2 g = vec2(p.x, -p.y) + WALL * 0.5, dir = vec2(d.x, -d.y), id = floor(g), s = vec2(dir.x > 0.0 ? 1.0 : -1.0, dir.y > 0.0 ? 1.0 : -1.0);
  vec2 inv = 1.0 / max(abs(dir), vec2(1e-6)), tx = (s * (id - g) + max(s, 0.0)) * inv;
  vec3 col = vec3(0.0); float left = 1.0, half_ = pxAng * 0.5; plain = false;
  for (int n = 0; n < 9; n++) {
    vec2 mid = id + 0.5; float in_ = step(0.0, id.x) * step(0.0, id.y) * step(id.x, WALL.x - 1.0) * step(id.y, WALL.y - 1.0);
    float a = turn(id), lift = near(tSpill, mid, 0.5).a * 0.30 * in_; vec2 cs = vec2(cos(a), sin(a));
    vec3 q = p - vec3(mid.x - WALL.x * 0.5, WALL.y * 0.5 - mid.y, HD + 0.02 + lift + 0.26 * abs(cs.y)), e = d;
    if (a > 0.0) { q = vec3(q.x * cs.x - q.z * cs.y, q.y, q.z * cs.x + q.x * cs.y); e = vec3(d.x * cs.x - d.z * cs.y, d.y, d.z * cs.x + d.x * cs.y); }
    e += vec3(lessThan(abs(e), vec3(1e-5))) * 1e-5;
    float th = t0 - q.z / e.z, soft = lens * abs(th - axisY.w) / axisY.w, r = half_ * th + soft;
    // how deep the ray goes into the block, or how nearly it misses, against the size of a blurred point
    vec3 m = 1.0 / e, k = abs(m) * (vec3(HW, HW, HD) + r), t1 = -m * q - k, t2 = -m * q + k;
    float tN = max(max(t1.x, t1.y), t1.z), tF = min(min(t2.x, t2.y), t2.z);
    if (tF > tN) {
      vec3 c = q + e * 0.5 * (tN + tF), b = abs(c) - vec3(HW - RAD, HW - RAD, HD - RAD);
      float sd = length(max(b, 0.0)) + min(max(b.x, max(b.y, b.z)), 0.0) - RAD, cover = smoothstep(r, -r, sd);
      if (cover > 0.004) {
        float h = block(q, e, vec3(HW - RAD, HW - RAD, HD - RAD), RAD); vec3 l;
        if (h > 0.0) l = q + e * h; else l = clamp(c, -vec3(HW, HW, HD), vec3(HW, HW, HD));
        vec3 w = max(abs(l) - vec3(HW - RAD, HW - RAD, HD - RAD), 0.0), nn = normalize(sign(l) * w + vec3(0.0, 0.0, 1e-5));
        col += left * cover * glass(l, nn, e, id, cs, pxAng * th, soft) * 1.0; left *= 1.0 - cover;
        if (left < 0.02) { plain = n == 0 && h > 0.0 && max(abs(l.x), abs(l.y)) < HW - RAD - pxAng * th * 0.7; return col; }
      }
    }
    if (min(tx.x, tx.y) > far) break;
    if (tx.x < tx.y) { tx.x += inv.x; id.x += s.x; } else { tx.y += inv.y; id.y += s.y; }
  }
  return col + left * plate((p + d * far).xy);
}

// Stephen Hill's fit of the ACES film curve, from Baking Lab by MJP and David Neubelt (MIT)
vec3 aces(vec3 x) {
  x = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x, 0.0, 1.0);
}

void main() {
  lit1 = pow(ink1.rgb, vec3(2.2)); lit2 = pow(ink2.rgb, vec3(2.2)); lit3 = pow(ink3.rgb, vec3(2.2));
  tint = pow(back.rgb, vec3(2.2)); tint *= min(1.0, 0.04 / max(dot(tint, LUM), 1e-4)); // kept dark when the theme is light
  float asp = axisX.w; vec2 uv = qt_TexCoord0, q = (uv * 2.0 - 1.0) * vec2(asp, -1.0);
  q *= (1.0 + BOW * dot(q, q) / (asp * asp + 1.0)) * eye.w; // the tube's glass is curved
  vec3 ray = axisX.xyz * q.x + axisY.xyz * q.y + axisZ.xyz, d = normalize(ray), c = vec3(0.001, 0.0015, 0.002);
  vec2 e = abs(uv - 0.5) * 2.0 * vec2(asp, 1.0) - vec2(asp, 1.0) + 0.10; float edge = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.10;
  if (d.z < -1e-3 && edge < 0.0) {
    float px = 2.0 * eye.w / tall;
    float t = (0.40 - eye.z) / d.z, blur = axisZ.w * abs(t - axisY.w) / axisY.w / (px * t);
    if (quality > 1.5 && blur > 1.5) {
      // out of focus: four rays from round the lens, turned differently for each pixel so that no double edges show
      float spin = hash(gl_FragCoord.xy + 17.0) * 1.5707963; c = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        float a = float(i) * 1.5707963 + spin; vec3 from = (axisX.xyz * cos(a) + axisY.xyz * sin(a)) * axisZ.w * 0.62;
        c += wall(eye.xyz + from, normalize(ray * axisY.w - from), px, axisZ.w * 0.7) * 0.25;
      }
    }
    else {
      c = wall(eye.xyz, d, px, axisZ.w);
      // from far off a bevel is under two pixels wide, so it takes a second look
      if (quality > 0.5 && px * axisY.w > 0.030 && !plain) c = 0.5 * (c + wall(eye.xyz, normalize(ray + (axisX.xyz + axisY.xyz) * 0.5 * px), px, axisZ.w));
    }
    vec3 at3 = eye.xyz + d * ((0.55 - eye.z) / d.z); vec2 at = vec2(at3.x, -at3.y) + WALL * 0.5;
    // streaks behind whatever moves: light gathered along the travel, red to the tail and blue to the head
    vec2 v = (texture(tMove, place(floor(at) + 0.5, 0.5)).rg * 255.0 - 128.0) / 127.0 * 5.0; float len = length(v);
    if (len > 0.35) {
      vec3 s = vec3(0.0), w = vec3(0.0); float jit = hash(gl_FragCoord.xy + fract(clock) * 61.0) - 0.5;
      for (int i = 0; i < 8; i++) {
        float k = (float(i) + 0.5 + jit) / 8.0, h = (k - 0.5) * 1.3; vec3 z = max(vec3(1.0 + h, 1.0, 1.0 - h), 0.0) * (1.0 - 0.35 * k);
        s += light(at + v * mix(-0.35, 1.0, k)) * 1.9 * z; w += z;
      }
      c = mix(c, c * 0.40 + s / w * 1.7 * 0.75, smoothstep(0.35, 1.2, len));
    }
    vec3 near = spill(at), out_ = wide(at);
    c += near * 0.10 + out_ * 0.10; // glow
    c += vec3(mix(out_.r, dot(out_, LUM), 0.45), mix(mix(near.g, out_.g, 0.4), dot(near, LUM), 0.45), near.b) * vec3(1.0, 0.42, 0.20) * 0.05; // light that has been through the film and back
  }
  // the tube: its rounded dark edge, a bright bar rolling slowly through, a film of window light on the glass
  c *= 1.0 + 0.045 * exp(-pow(fract(uv.y + clock * 0.07) - 0.5, 2.0) * 26.0);
  c *= (1.0 - 0.46 * smoothstep(0.35, 0.95, length((uv - 0.5) * vec2(1.5, 1.0)))) * mix(0.55, 1.0, 1.0 - smoothstep(-0.22, 0.0, edge));
  vec2 w = vec2((uv.x - 0.16 + (uv.y - 0.2) * 0.10) / 0.10, (uv.y - 0.20) / 0.16);
  c += vec3(0.0040, 0.0060, 0.0095) * (1.0 - smoothstep(0.7, 1.15, max(abs(w.x), abs(w.y)))) * (0.3 + 0.7 * smoothstep(0.02, 0.10, abs(w.x))) * (0.3 + 0.7 * smoothstep(0.02, 0.08, abs(w.y + 0.2)));
  c *= 1.0 - smoothstep(-0.010, 0.0, edge);
  vec3 lit = c * 1.25 * expo; float grain = hash(gl_FragCoord.xy + fract(clock) * 311.0) - 0.5;
  c = aces(lit);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)) + grain * 0.010;
  if (headroom > 0.0) {
    // HDR: the same picture as linear light, with what SDR had to squeeze under white let out, its color kept
    c = pow(max(c, vec3(0.0)), vec3(2.2));
    float most = max(lit.r, max(lit.g, lit.b)), over = most * most / (most * most + 9.0);
    c = mix(c, max(lit, 0.0) / max(most, 1e-4) * max(c.r, max(c.g, c.b)), over * 0.5) * (1.0 + (max(headroom, 1.0) - 1.0) * over) * white;
  }
  fragColor = vec4(c, 1.0) * qt_Opacity;
}
