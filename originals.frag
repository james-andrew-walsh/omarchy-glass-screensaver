#version 440
// Glass originals: Prism and Sunrise. Light behind and in front of the same glass wall as
// glass.frag, whose block, room, tube and tone these are. Nothing is recorded: the light is a formula
// of the time, read where each tile bends the view to. One pass, one or two rays a pixel.
// The block, room, tube and tone are copied from glass.frag: a change to them there has to be made here too.
layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;
layout(std140, binding = 0) uniform buf {
  mat4 qt_Matrix;
  float qt_Opacity;
  vec4 c0, c1, c2, c3, c4, c5, c6; // the theme's red, orange, yellow, green, cyan, blue, magenta
  vec4 back;
  vec4 eye;                 // as in glass.frag
  vec4 axisX, axisY, axisZ;
  vec4 cue;                 // prism: how far the beam has come, the fan's angle, its strength, how settled the logo is
                            // sunrise: the sun's x and y in tiles, its strength, how much the logo glows
  float mode;               // 0 prism, 1 sunrise
  float glow;               // how much of the light there is: it sinks as the effect ends
  float expo;
  float tall;
  float clock;
  float headroom;           // as in glass.frag
  float white;              // as in glass.frag
  float quality;
};
layout(binding = 1) uniform sampler2D tLogo;
layout(binding = 2) uniform sampler2D tNoise;

const vec2 WALL = vec2(108.0, 60.0), MID = vec2(54.0, 30.0);
const float HW = 0.45, HD = 0.21, RAD = 0.10, BOW = 0.060, PI = 3.14159265;
const float DEEP = 5.0; // how far behind the wall the light is, in tiles
const vec3 LUM = vec3(0.30, 0.55, 0.15);
const vec3 FROM = vec3(-0.70, 0.40, 0.59); // where the white beam comes from

// Hash without Sine, by Dave Hoskins (MIT)
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 rich(vec3 c) { float g = dot(c, LUM); return max(vec3(0.0), g + (c - g) * 1.55); }
vec3 l0, l1, l2, l5, l6, tint; // colors as light, worked out once a pixel
vec3 noise(vec2 p) { return texture(tNoise, (fract(p / 256.0) * 256.0 + 1.0) / 258.0).rgb; } // it repeats every 256 pixels, inside a border of its own far side

vec3 h0, h1, h2, h3, h4, h5, h6; // the same colors, to the power 1.1
// the theme's colors in the order of a rainbow, x from 0 to 1
vec3 rainbow(float x) {
  x = clamp(x, 0.0, 1.0) * 6.0;
  vec3 c = x < 3.0 ? (x < 1.0 ? mix(h0, h1, x) : x < 2.0 ? mix(h1, h2, x - 1.0) : mix(h2, h3, x - 2.0))
    : (x < 4.0 ? mix(h3, h4, x - 3.0) : x < 5.0 ? mix(h4, h5, x - 4.0) : mix(h5, h6, x - 5.0));
  return rich(c * c);
}

vec2 aim; // which way the fan points
// ---- the light. `p` is in tiles from the top left; `soft` is how blurred it is wanted, in tiles
const float SPAN = 1.25; // how wide the fan opens
vec3 prism(vec2 p, float soft) {
  vec2 v = p - MID; float r2 = dot(v, v), hit = smoothstep(0.92, 1.0, cue.x) * (1.0 - cue.w) * 0.8 * glow;
  vec3 c = vec3(0.0);
  if (hit > 0.0) c = vec3(1.0, 0.97, 0.92) * hit * ((r2 < 90.0 ? 5.0 * exp(-r2 / (1.6 + soft * soft)) : 0.0) + 0.4 / (1.0 + r2 * 0.25));
  // most of the wall is outside the fan: turn p to the fan's middle and see, before any angle is worked out
  if (cue.z * glow <= 0.0) return c;
  float r = sqrt(r2) + 1e-3, open = SPAN * smoothstep(0.0, 0.5, cue.z); vec2 f = vec2(dot(v, aim), dot(v, vec2(-aim.y, aim.x)));
  float e = 0.05 + (0.3 + soft) / (r * max(open, 0.1)), most = (0.5 + e) * open;
  if (most < 1.5 && f.x < r * cos(most)) return c;
  float off = atan(f.y, f.x), x = off / max(open, 0.02) + 0.5; // 0 in the middle of the fan
  float in_ = smoothstep(-e, e, x) * smoothstep(-e, e, 1.0 - x);
  float much = clamp(soft * 0.5, 0.0, 1.0), ray = 0.95; // from two tiles of blur on, the threads have run together
  if (much < 1.0) {
    float thread = noise(vec2(off * 95.0, clock * 5.0 + r * 0.05)).g, fine = noise(vec2(off * 160.0 + 40.0, 90.0 - clock * 3.0)).b;
    ray = mix(0.28 + 2.2 * thread * thread * (0.4 + fine), 0.95, much);
  }
  return c + rainbow(x) * in_ * ray * 1.7 / (0.55 + r * 0.022) * smoothstep(0.0, 1.0, cue.z) * smoothstep(0.0, 1.0, cue.z * 130.0 - r) * glow;
}

vec3 sunrise(vec2 p, float soft) {
  vec2 v = p - cue.xy; float r = length(v), up = clamp((62.0 - p.y) / 62.0, 0.0, 1.0);
  float a = atan(v.y, v.x), ray = noise(vec2(a * 40.7437 + clock * 0.6, 20.0 + clock * 0.8)).g; // whole turns of the picture, so no seam
  float risen = smoothstep(72.0, 34.0, cue.y);
  float low = exp(-up * mix(6.5, 2.0, risen)); // the band along the horizon
  vec3 sky = mix(mix(l0, l1, low), l6 * 0.6 + l5 * 0.7, smoothstep(0.10, 0.9, up)) * (low * mix(0.95, 0.34, risen) + 0.09);
  float halo = 1.0 / (1.0 + r * r * 0.009), near = exp(-r * 0.10);
  vec3 round_ = mix(l0, l1, halo) * halo * (0.18 + 1.1 * ray * ray * mix(1.0, 0.6, clamp(soft * 0.1, 0.0, 1.0))) + mix(l1, l2, near) * near * 1.3;
  vec3 disc = mix(l1 * 1.3 + l2 * 0.6, mix(l2, vec3(1.0, 0.95, 0.85), 0.6) * 2.0, smoothstep(5.5, 1.0, r)) * smoothstep(6.0 + soft, 4.6 - min(soft, 4.5), r) * 2.6 * (1.0 - 0.9 * cue.w);
  return (sky + round_ + disc) * cue.z * glow;
}
vec3 behind(vec2 p, float soft) { return mode < 0.5 ? prism(p, soft) : sunrise(p, soft); }

// how much of the logo a tile is, and how it burns once it has caught the light
vec3 mask(vec2 p) { vec2 q = smoothstep(vec2(-1.0), vec2(0.5), p) * smoothstep(vec2(-1.0), vec2(0.5), WALL - p); return texture(tLogo, clamp(p, vec2(0.5), WALL - 0.5) / WALL).rgb * q.x * q.y; }
vec3 burn(vec2 p) {
  if (mode < 0.5) {
    // the fan starts at a quarter turn and leaves every tile it has passed alight, first in the color of its trailing edge
    vec2 v = p - MID; float a = mod(atan(v.y, v.x) - PI * 0.5, 2.0 * PI), gone = cue.y - PI * 0.5 - SPAN * 0.5 - a;
    float on = smoothstep(-0.10, 0.10, gone) * (0.42 + 0.58 * cue.w + 0.9 * exp(-max(gone, 0.0) * 1.6));
    vec3 own = rainbow((p.x - 13.0) / 82.0); if (gone < 1.3) own = mix(l0, own, smoothstep(0.1, 1.3, gone));
    return own * on * step(0.001, cue.z + cue.w) * glow;
  }
  float near = 1.0 / (1.0 + dot(p - cue.xy, p - cue.xy) * 0.0016);
  return mix(l1, l2, near) * cue.w * (0.35 + 0.75 * near) * glow;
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

vec3 glass(vec3 p, vec3 n, vec3 d, vec2 id, float px, float soft) {
  float blur = clamp(soft * 3.0, 0.0, 1.0), logo = mask(id + 0.5).r;
  vec3 E = logo > 0.002 ? logo * burn(id + 0.5) : vec3(0.0);
  vec3 nb = n.z > 0.9 ? normalize(n + vec3(0.16 * p.xy, 0.0)) : n;
  float v = clamp(-dot(nb, d), 0.02, 1.0), fr = 0.04 + 0.96 * pow(1.0 - v, 5.0);
  vec2 at = id + 0.5 + vec2(p.x, -p.y), slant = d.xy / -d.z;
  float eta = 1.0 / 1.5, k = 1.0 - eta * eta * (1.0 - v * v); vec3 r = d * eta + nb * (eta * v - sqrt(k)), sum = vec3(0.0);
  float clear = mode < 0.5 ? 0.62 : mix(mix(0.80, 0.20, smoothstep(60.0, 34.0, cue.y)), 1.0, logo); // the logo's tiles are clear, the rest smoked
  if (r.z < -0.05) {
    vec2 q = p.xy + r.xy * (p.z + HD) / -r.z, over = step(vec2(HW), abs(q));
    q = mix(q, sign(q) * 2.0 * HW - q, over); float bounce = mix(1.0, 0.72, over.x) * mix(1.0, 0.72, over.y);
    vec2 u = clamp(q / HW, -1.0, 1.0), a = u * u; float fs = min(dot(a, a), 1.0), core = exp(-(a.x + a.y) * 2.6);
    sum += (E * ((0.20 + 0.80 * (1.0 - fs) * (1.0 - fs)) * 0.72 + core * 0.85) + dot(E, vec3(0.333)) * core * 0.22) * bounce * 2.2 * (1.0 - fr);
    // on out of the back, each tile a small lens, stronger for blue than for red: a little upside-down picture of the light, with colored rims
    vec2 to = q + slant * DEEP - u * (0.9 + 1.5 * a.yx + 1.1 * a), lens = u * (0.25 + 0.75 * a) * 0.55; vec2 w = id + 0.5;
    vec3 lo = behind(w + vec2(1.0, -1.0) * (to + lens), soft * 2.0), hi = behind(w + vec2(1.0, -1.0) * (to - lens), soft * 2.0);
    sum += vec3(lo.r, 0.5 * (lo.g + hi.g), hi.b) * clear * bounce * (0.55 + 0.45 * (1.0 - fs)) * 1.15 * (1.0 - fr);
  }
  float rise = smoothstep(-HD, HD, p.z), edge = 1.0 - smoothstep(0.80, 0.98, n.z); edge *= 1.0 - 0.6 * blur;
  sum += E * (0.16 + 0.50 * edge * rise) * 1.5;
  // a bevel looks along the wall: it flares with the light on the side it faces
  if (edge > 0.01) {
    vec3 here = behind(at + vec2(1.0, -1.0) * slant * DEEP, 3.0), there = behind(at + vec2(n.x, -n.y) * 7.0, 2.0);
    sum += (max(there - here * 0.6, 0.0) * 1.5 + there * 0.45) * edge * (0.35 + 0.65 * rise) * (mode > 0.5 ? 0.6 : 1.0);
  }
  vec3 m = mask(at + vec2(n.x, -n.y) * 0.6), own = m.g + m.b > 0.006 ? burn(at) : vec3(0.0); // the logo's light on its neighbors
  sum += own * (m.g * 0.34 + m.b * 0.10) * (1.0 - 0.8 * logo) * (0.6 + 1.4 * edge);
  vec3 q = d + nb * 2.0 * v;
  sum += room(normalize(q)) * fr * 1.25;
  sum += vec3(0.42, 0.62, 1.0) * glint(vec3(-0.40, 0.82, 0.40), n, d) * 0.22 + vec3(1.0, 0.55, 0.26) * glint(vec3(0.90, -0.30, 0.32), n, d) * 0.14;
  if (mode < 0.5) sum += vec3(1.0, 0.97, 0.92) * glint(FROM, n, d) * (0.6 + 9.0 * edge) * smoothstep(0.92, 1.0, cue.x) * (1.0 - cue.w) / (1.0 + dot(at - MID, at - MID) * 0.02); // the beam's own glare
  return sum + (0.004 + tint * 0.35) * (0.35 + 0.65 * clamp(dot(n, vec3(-0.35, 0.55, 0.75)), 0.0, 1.0)) * (0.6 + 0.4 * rise);
}

// the gaps: light leaks straight through
vec3 gap(vec3 p, vec3 d) {
  vec2 at = vec2(p.x, -p.y) + MID; vec3 m = mask(at);
  return behind(at + vec2(1.0, -1.0) * d.xy / -d.z * DEEP, 0.5) * 0.30 + (m.g > 0.006 ? burn(at) * m.g * 0.12 : vec3(0.0)) + vec3(0.0015, 0.002, 0.0028);
}

bool plain; // whether the last ray met the flat middle of a tile, where a second look would see the same
// `lens` is how wide a lens this one ray has to stand for
vec3 wall(vec3 o, vec3 d, float pxAng, float lens) {
  float t0 = (1.32 - o.z) / d.z, far = (-0.02 - o.z) / d.z - t0; vec3 p = o + d * t0;
  vec2 g = vec2(p.x, -p.y) + WALL * 0.5, dir = vec2(d.x, -d.y), id = floor(g), s = vec2(dir.x > 0.0 ? 1.0 : -1.0, dir.y > 0.0 ? 1.0 : -1.0);
  vec2 inv = 1.0 / max(abs(dir), vec2(1e-6)), tx = (s * (id - g) + max(s, 0.0)) * inv;
  vec3 col = vec3(0.0); float left = 1.0, half_ = pxAng * 0.5; plain = false;
  for (int n = 0; n < 9; n++) {
    vec2 mid = id + 0.5;
        vec3 q = p - vec3(mid.x - WALL.x * 0.5, WALL.y * 0.5 - mid.y, HD + 0.02 ), e = d;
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
        col += left * cover * glass(l, nn, e, id, pxAng * th, soft) * 1.0; left *= 1.0 - cover;
        if (left < 0.02) { plain = n == 0 && h > 0.0 && max(abs(l.x), abs(l.y)) < HW - RAD - pxAng * th * 0.7; return col; }
      }
    }
    if (min(tx.x, tx.y) > far) break;
    if (tx.x < tx.y) { tx.x += inv.x; id.x += s.x; } else { tx.y += inv.y; id.y += s.y; }
  }
  return col + left * gap(p + d * far, d);
}

// Stephen Hill's fit of the ACES film curve, from Baking Lab by MJP and David Neubelt (MIT)
vec3 aces(vec3 x) {
  x = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x, 0.0, 1.0);
}

// light in the air in front of the wall, where the glass throws it
vec3 air(vec2 uv, vec3 d, vec2 at) {
  vec3 c = vec3(0.0); float jit = hash(gl_FragCoord.xy + fract(clock) * 61.0);
  if (mode < 0.5) {
    c += prism(at, 1.2) * 0.13;
    // the white beam: how near the view passes to a line that ends on the glass
    vec3 end = vec3(0.0, 0.0, 0.44), f = normalize(FROM), w = eye.xyz - end; float b = dot(d, f), dw = dot(d, w), fw = dot(f, w), den = 1.0 - b * b;
    float s = clamp((fw - b * dw) / max(den, 1e-4), 95.0 * (1.0 - cue.x), 95.0), t = max(s * b - dw, 0.0); vec3 gap_ = w + d * t - f * s; float r2 = dot(gap_, gap_);
    float on = smoothstep(0.0, 0.05, cue.x) * (1.0 - cue.w), dust = 0.7 + 0.6 * noise(vec2(s * 3.0 - clock * 9.0, 33.0)).g;
    c += vec3(1.0, 0.97, 0.93) * on * dust * (2.6 * exp(-r2 * 14.0) + 0.16 / (1.0 + r2 * 3.0));
  } else {
    // shafts: what shines through the logo's clear tiles, followed back towards the sun
    vec2 v = cue.xy - at; float sum = 0.0, much = 1.0;
    for (int i = 0; i < 10; i++) { float k = (float(i) + jit) / 10.0; sum += mask(at + v * k * 0.62).r * much; much *= 0.86; }
    float r = length(v), up = smoothstep(66.0, 40.0, cue.y);
    c += mix(l1, mix(l2, vec3(1.0, 0.93, 0.8), 0.35), 1.0 / (1.0 + r * 0.05)) * sum * 0.17 * up * cue.z * glow / (1.0 + r * 0.022);
    c += sunrise(at, 6.0) * 0.045;
  }
  vec3 m = mask(at); return m.g + m.b > 0.006 ? c + burn(at) * (m.g * 0.10 + m.b * 0.10) : c;
}

void main() {
  h0 = pow(c0.rgb, vec3(1.1)); h1 = pow(c1.rgb, vec3(1.1)); h2 = pow(c2.rgb, vec3(1.1)); h3 = pow(c3.rgb, vec3(1.1)); h4 = pow(c4.rgb, vec3(1.1)); h5 = pow(c5.rgb, vec3(1.1)); h6 = pow(c6.rgb, vec3(1.1));
  aim = vec2(cos(cue.y), sin(cue.y));
  l0 = rich(h0 * h0); l1 = rich(h1 * h1); l2 = rich(h2 * h2); l5 = rich(h5 * h5); l6 = rich(h6 * h6);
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
    c += air(uv, d, at);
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
