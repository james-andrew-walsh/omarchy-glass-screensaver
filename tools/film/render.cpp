// Draws a wall of lit glass tiles, one picture per frame, on the processor alone.
//
// Every tile is a bevelled glass block over a dark plate with a phosphor at its foot, so what is
// seen of the light is bent by the glass, folds at the block's sides and spills onto its
// neighbours. The recipe is the site's (src/crt/works/name.js, spill.js, post.js), which follows
// Organon's (organon-render/src/cube.wgsl and fx.wgsl, MIT or Apache-2.0): colour as emission, a
// glow that falls off across the face, a clear coat, light that spills from tile to tile, streaks
// behind what moves, halation. A ray for every sample finds its tile exactly, which a browser
// could not afford in this number.
//
//   g++ -O3 -march=native -ffast-math -fopenmp -std=c++20 render.cpp -o render
//   ./render <scene.bin> <first> <last> <step> <width> <height> <samples>   raw rgb24 on stdout
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <algorithm>
#include <string>
using std::max; using std::min; using std::vector;

struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline V operator*(V a, float k) { return {a.x * k, a.y * k, a.z * k}; }
static inline V& operator+=(V& a, V b) { a = a + b; return a; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V unit(V a) { return a * (1 / sqrtf(max(dot(a, a), 1e-12f))); }
static inline float clamp(float x, float a = 0, float b = 1) { return x < a ? a : x > b ? b : x; }
static inline float smooth(float a, float b, float x) { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }
static inline float mix(float a, float b, float k) { return a + (b - a) * k; }
static inline V mix(V a, V b, float k) { return a + (b - a) * k; }
static inline float lum(V c) { return c.x * 0.30f + c.y * 0.55f + c.z * 0.15f; }
static inline float hash(int x, int y) { uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffffff) / 16777216.f; }
static inline float vnoise(float x, float y) { int i = (int)floorf(x), j = (int)floorf(y); float f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g); }

// ---------------------------------------------------------------- what scene.mjs hands over
struct Head { int32_t magic, C, R, frames, fontW, fontH, stride, spare; };
struct Frame { // floats, in this order
  float eye[3], aim[3], roll, fov, focus, lens, time, open, tint[3], key, fade, streak, words, pad[5];
};
struct Tile { float r, g, b, vx, vy, turn, lift, pad; };
struct Text { int32_t n; };

static const float HW = 0.45f, HD = 0.21f, RAD = 0.10f; // half width and half depth of a block, and its bevel
static int C, R;
static const Tile* T; static const Frame* F;
static vector<V> spillMap, wide; // light arriving at each tile, near and from further off

static inline V texel(const vector<V>& m, int i, int j) { return (i < 0 || j < 0 || i >= C || j >= R) ? V{0, 0, 0} : m[j * C + i]; }
static inline V tap(const vector<V>& m, float x, float y) { // x, y in tiles, a tile's middle at .5
  x -= 0.5f; y -= 0.5f; int i = (int)floorf(x), j = (int)floorf(y); float f = x - i, g = y - j;
  return mix(mix(texel(m, i, j), texel(m, i + 1, j), f), mix(texel(m, i, j + 1), texel(m, i + 1, j + 1), f), g);
}

static void gather() {
  const int far = 4; spillMap.assign(C * R, {0, 0, 0}); wide.assign(C * R, {0, 0, 0});
  float w[2 * far + 1][2 * far + 1], all = 0;
  for (int y = -far; y <= far; y++) for (int x = -far; x <= far; x++) { float d2 = x * x + y * y, k = 1 - d2 * d2 / 625.f; k = k > 0 ? k * k / (1 + d2 / 1.5f) : 0; w[y + far][x + far] = k; all += k; }
  #pragma omp parallel for schedule(static)
  for (int j = 0; j < R; j++) for (int i = 0; i < C; i++) {
    V s{0, 0, 0};
    for (int y = max(-far, -j); y <= min(far, R - 1 - j); y++) for (int x = max(-far, -i); x <= min(far, C - 1 - i); x++) { const Tile& t = T[(j + y) * C + i + x]; float k = w[y + far][x + far] * clamp(cosf(t.turn), 0, 1); s.x += t.r * k; s.y += t.g * k; s.z += t.b * k; }
    spillMap[j * C + i] = s * (1 / all);
  }
  vector<V> a(C * R); const int W = 14; float g[2 * W + 1], ga = 0;
  for (int k = -W; k <= W; k++) ga += g[k + W] = expf(-k * k / 70.f);
  for (int j = 0; j < R; j++) for (int i = 0; i < C; i++) { V s{0, 0, 0}; for (int k = max(-W, -i); k <= min(W, C - 1 - i); k++) s += spillMap[j * C + i + k] * g[k + W]; a[j * C + i] = s * (1 / ga); }
  for (int j = 0; j < R; j++) for (int i = 0; i < C; i++) { V s{0, 0, 0}; for (int k = max(-W, -j); k <= min(W, R - 1 - j); k++) s += a[(j + k) * C + i] * g[k + W]; wide[j * C + i] = s * (1 / ga); }
}

// where a ray meets a rounded block round the origin (after Inigo Quilez, MIT), or -1
static float block(V ro, V rd, V size, float rad) {
  V m{1 / rd.x, 1 / rd.y, 1 / rd.z}, n = m * ro, k{fabsf(m.x) * (size.x + rad), fabsf(m.y) * (size.y + rad), fabsf(m.z) * (size.z + rad)};
  float tN = max(max(-n.x - k.x, -n.y - k.y), -n.z - k.z), tF = min(min(-n.x + k.x, -n.y + k.y), -n.z + k.z);
  if (tN > tF || tF < 0) return -1;
  V p = ro + rd * tN, s{p.x < 0 ? -1.f : 1.f, p.y < 0 ? -1.f : 1.f, p.z < 0 ? -1.f : 1.f};
  ro = ro * s; rd = rd * s; p = p * s - size;
  if (min(min(max(p.x, p.y), max(p.y, p.z)), max(p.z, p.x)) < 0) return tN;
  V oc = ro - size, dd = rd * rd, oo = oc * oc, od = oc * rd; float ra2 = rad * rad, t = 1e20f;
  { float b = od.x + od.y + od.z, c = oo.x + oo.y + oo.z - ra2, h = b * b - c; if (h > 0) t = -b - sqrtf(h); }
  { float a = dd.y + dd.z, b = od.y + od.z, c = oo.y + oo.z - ra2, h = b * b - a * c; if (h > 0) { h = (-b - sqrtf(h)) / a; if (h > 0 && h < t && ro.x + rd.x * h < size.x) t = h; } }
  { float a = dd.z + dd.x, b = od.z + od.x, c = oo.z + oo.x - ra2, h = b * b - a * c; if (h > 0) { h = (-b - sqrtf(h)) / a; if (h > 0 && h < t && ro.y + rd.y * h < size.y) t = h; } }
  { float a = dd.x + dd.y, b = od.x + od.y, c = oo.x + oo.y - ra2, h = b * b - a * c; if (h > 0) { h = (-b - sqrtf(h)) / a; if (h > 0 && h < t && ro.z + rd.z * h < size.z) t = h; } }
  return t > 1e19f ? -1 : t;
}

// the room the glass gives back: near dark, a tall cool window up on the left, a warm strip low on the right
static V room(V d) {
  float up = smooth(-0.4f, 0.9f, d.y); V c = mix(V{0.004f, 0.006f, 0.010f}, V{0.012f, 0.017f, 0.028f}, up);
  if (d.z > 0.05f) {
    float x = d.x / d.z, y = d.y / d.z;
    float wx = (x + 0.95f) / 0.42f, wy = (y - 0.72f) / 0.50f, q = max(fabsf(wx), fabsf(wy));
    float win = 1 - smooth(0.72f, 1.10f, q); win *= 0.35f + 0.65f * smooth(0.05f, 0.14f, fabsf(wx - 0.05f));
    c += V{0.50f, 0.74f, 1.15f} * win * F->key;
    float sx = (x - 1.25f) / 0.22f, sy = (y + 0.45f) / 1.1f; c += V{1.25f, 0.62f, 0.26f} * (expf(-sx * sx - sy * sy) * 0.8f * F->key);
  }
  return c;
}

static float PXT = 0.05f; // roughly how many tiles a pixel covers, set per ray

static V glass(V p, V n, V d, const Tile& t, int i, int j, float ca, float sa, float px) {
  // p, n and d as the tile sees them; light leaves through its front
  V E{t.r, t.g, t.b}; float v = max(0.02f, -dot(n, d));
  V nb = n; if (n.z > 0.9f) { nb.x += 0.16f * p.x; nb.y += 0.16f * p.y; nb = unit(nb); } // the face is a little domed
  v = clamp(-dot(nb, d), 0.02f, 1.f);
  float fr = 0.04f + 0.96f * powf(1 - v, 5);
  // through the glass: bent at the surface, down to the phosphor, folding at the sides
  const float eta = 1 / 1.5f; float k = 1 - eta * eta * (1 - v * v); V r = d * eta + nb * (eta * v - sqrtf(k));
  V sum{0, 0, 0};
  float front = p.z + HD; // height over the foot
  if (r.z < -0.05f) {
    float go = front / -r.z, x = p.x + r.x * go, y = p.y + r.y * go;
    float bounce = 1;
    if (fabsf(x) > HW) { x = (x > 0 ? 2 * HW : -2 * HW) - x; bounce = 0.72f; } if (fabsf(y) > HW) { y = (y > 0 ? 2 * HW : -2 * HW) - y; bounce *= 0.72f; }
    float u = clamp(x / HW, -1, 1), w = clamp(y / HW, -1, 1), a = u * u, b = w * w, fs = min(a * a + b * b, 1.f), face = (1 - fs) * (1 - fs);
    float core = expf(-(a + b) * 2.6f);
    float fine = clamp((0.030f - px) / 0.018f); // the phosphor's own dots, only from close by
    float line = 1 + 0.24f * fine * cosf(w * 3.14159f * 3.5f);
    V mask{1 + 0.30f * fine * cosf(6.28318f * (u * 1.5f)), 1 + 0.30f * fine * cosf(6.28318f * (u * 1.5f - 0.3333f)), 1 + 0.30f * fine * cosf(6.28318f * (u * 1.5f + 0.3333f))};
    float shape = (0.20f + 0.80f * face) * 0.72f + core * 0.85f;
    float white = (E.x + E.y + E.z) * 0.333f * core * 0.22f;
    sum += (E * shape + V{white, white, white}) * mask * (line * bounce * 2.5f * (1 - fr));
  }
  float edge = 1 - smooth(0.80f, 0.98f, n.z); // light the glass itself carries out at the bevels
  sum += E * ((0.16f + 0.50f * edge * smooth(-HD, HD, p.z)) * 1.5f);
  // from the neighbours: each one's light lands on the side that faces it
  V nw{n.x * ca + n.z * sa, n.y, n.z * ca - n.x * sa};
  float ax = i + 0.5f + p.x, ay = j + 0.5f - p.y; V here = tap(spillMap, ax, ay);
  V gx = tap(spillMap, ax + 0.7f, ay) - tap(spillMap, ax - 0.7f, ay), gy = tap(spillMap, ax, ay - 0.7f) - tap(spillMap, ax, ay + 0.7f);
  V sd = gx * nw.x + gy * nw.y; auto toward = [](float s) { return s > 0 ? s * 2.6f : -s * 0.5f; };
  float own = 1 - 0.8f * min(1.f, dot(E, V{0.6f, 0.6f, 0.6f}));
  sum += (here * (0.22f + 0.18f * nw.z) + V{toward(sd.x), toward(sd.y), toward(sd.z)}) * (1.05f * own);
  // the clear coat: the room off the face, the neighbours' light off the bevels
  V q = d + nb * (2 * v); V qw{q.x * ca + q.z * sa, q.y, q.z * ca - q.x * sa};
  float low = clamp(1 - qw.z * 1.3f);
  V refl = room(unit(qw)) + (tap(wide, ax + qw.x * 5, ay - qw.y * 5) * 1.6f + tap(spillMap, ax + qw.x * 1.4f, ay - qw.y * 1.4f) * 3.2f) * low;
  sum += refl * fr * 1.25f;
  // two lamps in the room, cool from above and warm from low on the right, caught by the bevels
  auto glint = [&](V L, float hard) { V h = unit(L + V{-(d.x * ca + d.z * sa), -d.y, -(d.z * ca - d.x * sa)}); return powf(clamp(nw.x * h.x + nw.y * h.y + nw.z * h.z), hard); };
  sum += V{0.42f, 0.62f, 1.0f} * ((glint({-0.40f, 0.82f, 0.40f}, 70) * 0.34f + 0.030f * clamp(-0.4f * nw.x + 0.82f * nw.y + 0.1f * nw.z)) * F->key) + V{1.0f, 0.55f, 0.26f} * ((glint({0.90f, -0.30f, 0.32f}, 70) * 0.22f + 0.022f * clamp(0.9f * nw.x - 0.3f * nw.y)) * F->key);
  // what an unlit block is: smoked glass, with a trace of the theme's own background in it
  float lamb = 0.35f + 0.65f * clamp(nw.x * -0.35f + nw.y * 0.55f + nw.z * 0.75f);
  sum += V{F->tint[0], F->tint[1], F->tint[2]} * (lamb * (0.6f + 0.4f * smooth(-HD, HD, p.z)));
  return sum;
}

static V plate(V p, V d) {
  float ax = p.x + C * 0.5f, ay = R * 0.5f - p.y, cx = ax - floorf(ax) - 0.5f, cy = ay - floorf(ay) - 0.5f;
  float brush = vnoise(p.x * 0.5f, p.y * 26) * 0.6f + vnoise(p.x * 2, p.y * 70) * 0.4f;
  float gap = smooth(0.40f, 0.50f, max(fabsf(cx), fabsf(cy))); // under a block it is dark
  return tap(spillMap, ax, ay) * ((0.10f + 0.45f * brush) * gap * 0.8f) + V{0.0015f, 0.002f, 0.0028f};
}

struct Hit { V col; float t; };
static Hit trace(V o, V d, float pxAng) {
  const float TOP = 1.32f, LOW = -0.02f; // nothing of a tile is higher or lower than this
  if (d.z > -1e-4f) return {{0.001f, 0.0015f, 0.002f}, 1e3f};
  float t0 = (TOP - o.z) / d.z, t1 = (LOW - o.z) / d.z; V p = o + d * t0;
  float gx = p.x + C * 0.5f, gy = R * 0.5f - p.y, dx = d.x, dy = -d.y;
  int i = (int)floorf(gx), j = (int)floorf(gy), si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1;
  float tx = fabsf(dx) < 1e-7f ? 1e9f : ((dx > 0 ? i + 1 - gx : gx - i) / fabsf(dx)), ty = fabsf(dy) < 1e-7f ? 1e9f : ((dy > 0 ? j + 1 - gy : gy - j) / fabsf(dy));
  float ex = fabsf(dx) < 1e-7f ? 1e9f : 1 / fabsf(dx), ey = fabsf(dy) < 1e-7f ? 1e9f : 1 / fabsf(dy), len = t1 - t0;
  static const Tile dark{};
  for (int n = 0; n < 64; n++) {
    const Tile& t = (i >= 0 && j >= 0 && i < C && j < R) ? T[j * C + i] : dark;
    V c{i - C * 0.5f + 0.5f, R * 0.5f - j - 0.5f, HD + 0.02f + t.lift + (t.turn != 0 ? 0.26f * fabsf(sinf(t.turn)) : 0)};
    V q = o + d * (t0 - 0.0f) - c, e = d; float ca = 1, sa = 0;
    if (t.turn != 0) { ca = cosf(t.turn); sa = sinf(t.turn); q = {q.x * ca - q.z * sa, q.y, q.z * ca + q.x * sa}; e = {d.x * ca - d.z * sa, d.y, d.z * ca + d.x * sa}; }
    if (fabsf(e.x) < 1e-6f) e.x = 1e-6f; if (fabsf(e.y) < 1e-6f) e.y = 1e-6f; if (fabsf(e.z) < 1e-6f) e.z = 1e-6f;
    float h = block(q, e, {HW - RAD, HW - RAD, HD - RAD}, RAD);
    if (h > 0) {
      V l = q + e * h, w{fabsf(l.x) - (HW - RAD), fabsf(l.y) - (HW - RAD), fabsf(l.z) - (HD - RAD)};
      V nn{l.x < 0 ? -max(w.x, 0.f) : max(w.x, 0.f), l.y < 0 ? -max(w.y, 0.f) : max(w.y, 0.f), l.z < 0 ? -max(w.z, 0.f) : max(w.z, 0.f)};
      float th = t0 + h; return {glass(l, unit(nn), e, t, i, j, ca, sa, pxAng * th), th};
    }
    float next = min(tx, ty); if (next > len) break;
    if (tx < ty) { tx += ex; i += si; } else { ty += ey; j += sj; }
  }
  return {plate(o + d * t1, d), t1};
}

// ---------------------------------------------------------------- the picture
struct Img { int w, h; vector<V> p; Img(int w = 0, int h = 0) : w(w), h(h), p((size_t)w * h, V{0, 0, 0}) {} V& at(int x, int y) { return p[(size_t)y * w + x]; }
  V get(float x, float y) const { x = clamp(x - 0.5f, 0, w - 1.001f); y = clamp(y - 0.5f, 0, h - 1.001f); int i = (int)x, j = (int)y; float f = x - i, g = y - j; int i1 = min(i + 1, w - 1), j1 = min(j + 1, h - 1); return mix(mix(p[(size_t)j * w + i], p[(size_t)j * w + i1], f), mix(p[(size_t)j1 * w + i], p[(size_t)j1 * w + i1], f), g); } };

static Img half(const Img& a, bool first, float s) {
  Img o(max(1, a.w / 2), max(1, a.h / 2));
  #pragma omp parallel for schedule(static)
  for (int y = 0; y < o.h; y++) for (int x = 0; x < o.w; x++) {
    float X = (x + 0.5f) * a.w / o.w, Y = (y + 0.5f) * a.h / o.h;
    V c = a.get(X, Y) * 4 + a.get(X + 1, Y + 1) + a.get(X - 1, Y - 1) + a.get(X + 1, Y - 1) + a.get(X - 1, Y + 1); c = c * 0.125f;
    if (first) { c = {min(c.x, 24.f), min(c.y, 24.f), min(c.z, 24.f)}; c = c * smooth(0.30f, 1.6f, max(c.x, max(c.y, c.z))); }
    o.at(x, y) = c;
  }
  return o;
}
static void addUp(Img& a, const Img& b, float k) {
  #pragma omp parallel for schedule(static)
  for (int y = 0; y < a.h; y++) for (int x = 0; x < a.w; x++) {
    float X = (x + 0.5f) * b.w / a.w, Y = (y + 0.5f) * b.h / a.h; const float q = 0.5f;
    V c = b.get(X - 2 * q, Y) + b.get(X + 2 * q, Y) + b.get(X, Y - 2 * q) + b.get(X, Y + 2 * q) + (b.get(X + q, Y + q) + b.get(X - q, Y - q) + b.get(X + q, Y - q) + b.get(X - q, Y + q)) * 2;
    a.at(x, y) += c * (k / 12);
  }
}
static V aces(V v) {
  auto f = [](float x) { return (x * (x + 0.0245786f) - 0.000090537f) / (x * (0.983729f * x + 0.4329510f) + 0.238081f); };
  V x{0.59719f * v.x + 0.35458f * v.y + 0.04823f * v.z, 0.07600f * v.x + 0.90834f * v.y + 0.01566f * v.z, 0.02840f * v.x + 0.13383f * v.y + 0.83777f * v.z};
  x = {f(x.x), f(x.y), f(x.z)};
  return {clamp(1.60475f * x.x - 0.53108f * x.y - 0.07367f * x.z), clamp(-0.10208f * x.x + 1.10813f * x.y - 0.00605f * x.z), clamp(-0.00327f * x.x - 0.07276f * x.y + 1.07602f * x.z)};
}
static float srgb(float c) { return c <= 0.0031308f ? c * 12.92f : 1.055f * powf(c, 1 / 2.4f) - 0.055f; }

int main(int argc, char** argv) {
  if (argc < 8) { fprintf(stderr, "render <scene.bin> <first> <last> <step> <width> <height> <samples>\n"); return 1; }
  FILE* f = fopen(argv[1], "rb"); if (!f) return 1; Head h; if (fread(&h, sizeof h, 1, f) != 1 || h.magic != 0x474c4153) return 1;
  int first = atoi(argv[2]), last = min(atoi(argv[3]), h.frames - 1), step = atoi(argv[4]), W = atoi(argv[5]), H = atoi(argv[6]), S0 = atoi(argv[7]);
  C = h.C; R = h.R; vector<uint8_t> font(h.fontW * h.fontH); if (fread(font.data(), 1, font.size(), f) != font.size()) return 1;
  const long base = ftell(f), size = h.stride; vector<uint8_t> buf(size), out((size_t)W * H * 3);
  vector<float> lx(S0 * 2), ly(S0 * 2), ax(S0 * 2), ay(S0 * 2); // where in the pixel, and where on the lens
  for (int s = 0; s < S0 * 2; s++) { lx[s] = fmodf(0.5f + s * 0.754877666f, 1.f); ly[s] = fmodf(0.5f + s * 0.569840291f, 1.f); int e = s * 7 % (S0 * 2); float r = sqrtf((e + 0.5f) / (S0 * 2)), a = e * 2.399963f; ax[s] = r * cosf(a); ay[s] = r * sinf(a); } // the first few already reach the rim
  Img hdr(W, H), pic(W, H); vector<float> dep((size_t)W * H);

  for (int n = first; n <= last; n += step) {
    fseek(f, base + (long)n * size, SEEK_SET); if (fread(buf.data(), 1, size, f) != (size_t)size) return 1;
    F = (const Frame*)buf.data(); T = (const Tile*)(buf.data() + sizeof(Frame)); const int S = F->lens > 0 ? S0 * 2 : S0; // out of focus takes more looks
    const int32_t* tx = (const int32_t*)(buf.data() + sizeof(Frame) + sizeof(Tile) * C * R);
    gather();
    V eye{F->eye[0], F->eye[1], F->eye[2]}, aim{F->aim[0], F->aim[1], F->aim[2]}, fw = unit(aim - eye), rt = unit(cross(fw, {sinf(F->roll), cosf(F->roll), 0})), up = cross(rt, fw);
    const float th = tanf(F->fov * 0.5f), asp = (float)W / H, ang = 2 * th / H;
    // the tube's glass is curved: the picture bows out towards its edges
    const float bow = 0.030f;
    auto dir = [&](float px, float py) { float x = (px / W * 2 - 1) * asp, y = 1 - py / H * 2, r2 = (x * x + y * y) / (asp * asp + 1), k = 1 + bow * r2 * 2.0f; return V{x * k * th, y * k * th, 1}; };
    #pragma omp parallel for schedule(dynamic, 4)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      V sum{0, 0, 0}; float ws = 0, td = 0, least = 9, most = 0; int took = 0; float spin = hash(x, y) * 6.28318f, cs = cosf(spin), sn = sinf(spin);
      for (int s = 0; s < S; s++) {
        V q = dir(x + lx[s], y + ly[s]); V o = eye, d;
        if (F->lens > 0) { float u = (ax[s] * cs - ay[s] * sn) * F->lens, v = (ax[s] * sn + ay[s] * cs) * F->lens; o = eye + rt * u + up * v; V to = eye + (rt * q.x + up * q.y + fw) * F->focus; d = unit(to - o); }
        else d = unit(rt * q.x + up * q.y + fw);
        Hit hit = trace(o, d, ang); float w = 1 / (1 + 0.6f * lum(hit.col)); // so one hot sample does not make a jagged edge
        sum += hit.col * w; ws += w; td += hit.t; took++;
        float seen = sqrtf(lum(hit.col)); seen /= 1 + seen; least = min(least, seen); most = max(most, seen);
        if (s == (F->lens > 0 ? 5 : 3) && most - least < 0.016f) break; // nothing to see here that the first looks missed
      }
      hdr.at(x, y) = sum * (1 / ws); dep[(size_t)y * W + x] = td / took;
    }
    // streaks behind whatever moves: light gathered along the travel, red to the tail and blue to the head
    if (F->streak > 0) {
      auto seen = [&](V p, float& X, float& Y) { V q = p - eye; float z = dot(q, fw), a = dot(q, rt) / z / th, b = dot(q, up) / z / th, k = 1; for (int i = 0; i < 3; i++) { float A = a / k, B = b / k, r2 = (A * A + B * B) / (asp * asp + 1); k = 1 + bow * r2 * 2.0f; } X = (a / k / asp + 1) * 0.5f * W; Y = (1 - b / k) * 0.5f * H; };
      #pragma omp parallel for schedule(dynamic, 8)
      for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
        V b = hdr.at(x, y); pic.at(x, y) = b; V q = dir(x + 0.5f, y + 0.5f), d = rt * q.x + up * q.y + fw; if (d.z > -1e-4f) continue;
        V p = eye + d * ((0.55f - eye.z) / d.z); int i = (int)floorf(p.x + C * 0.5f), j = (int)floorf(R * 0.5f - p.y); if (i < 0 || j < 0 || i >= C || j >= R) continue;
        const Tile& t = T[j * C + i]; float len = hypotf(t.vx, t.vy) * F->streak; if (len < 0.35f) continue;
        float X, Y; seen(p + V{t.vx * F->streak, t.vy * F->streak, 0}, X, Y); float dx = X - x - 0.5f, dy = Y - y - 0.5f, jit = hash(x * 3 + n, y * 5) - 0.5f; V s{0, 0, 0}, w{0, 0, 0};
        const int K = 20; for (int k = 0; k < K; k++) { float e = (k + 0.5f + jit) / K, along = mix(-0.35f, 1, e), v = (e - 0.5f) * 1.3f; V c{max(1 + v, 0.f), 1, max(1 - v, 0.f)}; c = c * (1 - 0.35f * e); V g = hdr.get(x + 0.5f + dx * along, y + 0.5f + dy * along); s += V{min(g.x, 6.f), min(g.y, 6.f), min(g.z, 6.f)} * c; w += c; }
        V smear{s.x / w.x * 1.7f, s.y / w.y * 1.7f, s.z / w.z * 1.7f}; pic.at(x, y) = mix(b, b * 0.40f + smear * 0.75f, smooth(0.35f, 1.2f, len));
      }
      std::swap(hdr.p, pic.p);
    }
    // words, as the terminal draws them: each is x, y (in pixels of a 1080 line picture), size, rgb, level, count, characters
    { int m = *tx++; const float k = H / 1080.f;
      const int32_t* top = tx; for (int pass = 0; pass < 2; pass++) { tx = top; for (int q = 0; q < m; q++) { const float* a = (const float*)tx; float X0 = a[0] * k, Y0 = a[1] * k, z = a[2] * k; V c{a[3] * a[6], a[4] * a[6], a[5] * a[6]}; int len = tx[7]; tx += 8;
        if (!pass) { // the wall goes dark behind them
          float x1 = X0 + len * 8 * z, y1 = Y0 + 16 * z, m = 60 * k, lev = min(1.f, a[6] * 1.6f);
          for (int y = max(0, (int)(Y0 - m)); y < min((float)H, y1 + m); y++) for (int x = max(0, (int)(X0 - m)); x < min((float)W, x1 + m); x++) { float ex = max(max(X0 - x, x - x1), 0.f) / m, ey = max(max(Y0 - y, y - y1), 0.f) / m; V& t = hdr.at(x, y); t = t * (1 - 0.80f * lev * (1 - smooth(0, 1, hypotf(ex, ey)))); }
        }
        else for (int y = max(0, (int)Y0); y < min((float)H, Y0 + 16 * z); y++) for (int x = max(0, (int)X0); x < min((float)W, X0 + len * 8 * z); x++) {
          float cover = 0; for (int s = 0; s < 4; s++) { int gx = (int)((x + 0.25f + 0.5f * (s & 1) - X0) / z), gy = (int)((y + 0.25f + 0.5f * (s >> 1) - Y0) / z); if (gx < 0 || gy < 0 || gx >= len * 8 || gy >= 16) continue; int ch = tx[gx / 8]; cover += font[((ch / 16) * 16 + gy) * h.fontW + (ch % 16) * 8 + gx % 8] ? 0.25f : 0; }
          V& t = hdr.at(x, y); t = t * (1 - 0.85f * cover * min(1.f, a[6])) + c * cover; }
        tx += len; } } }
    // glow, and the warm halo of light that has been through the film and back
    vector<Img> ch; ch.reserve(6); const Img* src = &hdr; for (int l = 0; l < 6; l++) { ch.push_back(half(*src, l == 0, 1)); src = &ch.back(); }
    Img mid = ch[1], far = ch[3];
    for (int l = 5; l > 0; l--) addUp(ch[l - 1], ch[l], 0.85f);
    mid = ch[1]; far = ch[3];
    #pragma omp parallel for schedule(static)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      float u = (x + 0.5f) / W, v = (y + 0.5f) / H; V c = hdr.at(x, y), g = ch[0].get(u * ch[0].w, v * ch[0].h), a = mid.get(u * mid.w, v * mid.h), b = far.get(u * far.w, v * far.h);
      c += g * 0.15f; c += V{mix(b.x, lum(b), 0.45f), mix(mix(a.y, b.y, 0.4f), lum(a), 0.45f), a.z} * V{1.0f, 0.42f, 0.20f} * 0.050f;
      // the tube: its rounded dark edge, a bright bar rolling slowly through, a film of window light on the glass
      float qx = fabsf(u - 0.5f) * 2 * asp, qy = fabsf(v - 0.5f) * 2, rc = 0.10f, ex = qx - asp + rc, ey = qy - 1 + rc, edge = hypotf(max(ex, 0.f), max(ey, 0.f)) + min(max(ex, ey), 0.f) - rc;
      float roll = expf(-powf(fmodf(v + F->time * 0.07f, 1.f) - 0.5f, 2) * 26); c = c * (1 + 0.045f * roll);
      float dx = (u - 0.5f) * 1.5f, dy = v - 0.5f; c = c * (1 - 0.46f * smooth(0.35f, 0.95f, hypotf(dx, dy))) * mix(0.55f, 1, 1 - smooth(-0.22f, 0, edge));
      float wx = (u - 0.16f + (v - 0.2f) * 0.10f) / 0.10f, wy = (v - 0.20f) / 0.16f, win = (1 - smooth(0.7f, 1.15f, max(fabsf(wx), fabsf(wy)))) * (0.3f + 0.7f * smooth(0.02f, 0.10f, fabsf(wx))) * (0.3f + 0.7f * smooth(0.02f, 0.08f, fabsf(wy + 0.2f)));
      c += V{0.0040f, 0.0060f, 0.0095f} * win;
      c = c * (1 - smooth(-0.010f, 0, edge));
      c = aces(c * (1.25f * F->fade)); float nz = (hash(x + n * 7919, y + n * 104729) - 0.5f) * 0.010f;
      uint8_t* o = &out[((size_t)y * W + x) * 3]; o[0] = (uint8_t)(clamp(srgb(c.x) + nz) * 255 + 0.5f); o[1] = (uint8_t)(clamp(srgb(c.y) + nz) * 255 + 0.5f); o[2] = (uint8_t)(clamp(srgb(c.z) + nz) * 255 + 0.5f);
    }
    fwrite(out.data(), 1, out.size(), stdout);
  }
  return 0;
}
