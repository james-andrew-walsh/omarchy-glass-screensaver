#version 440
// The light tiles throw on each other, worked out from a recording's light for the two recorded
// frames that are on: the one below the other, and only when they change.
//   far 0: one pixel to a tile. The light from the tiles round it, and in alpha how far it has risen
//   far 1: a quarter of the size. The glow from much further off
// The three amounts are written as square roots. Gathered as tools/film/render.cpp does.
layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;
layout(std140, binding = 0) uniform buf {
  mat4 qt_Matrix;
  float qt_Opacity;
  vec4 grid; // frames across and down, the frame where the tiles start to turn over, frames a second
  float far;
  float n0;  // the frames to work out: this one
  float n1;  // and the next
};
layout(binding = 1) uniform sampler2D tLight;

const vec2 WALL = vec2(108.0, 60.0);

vec3 light(vec2 id, float n) { return texture(tLight, (vec2(mod(n, grid.x), floor(n / grid.x)) + (id + 0.5) / WALL) / grid.xy).rgb; }
// what a tile gives, as light: its three amounts, with what they have in common standing for white
vec3 gives(vec2 id, float n) {
  if (id.x < 0.0 || id.y < 0.0 || id.x >= WALL.x || id.y >= WALL.y) return vec3(0.0);
  vec3 c = light(id, n); float s = c.r + c.g + c.b - 2.0 * min(c.r, min(c.g, c.b));
  if (s < 0.01) return vec3(0.0);
  c *= pow(s, 1.2);
  if (n >= grid.z) { // it throws less as it turns away
    float a = clamp(((n - grid.z) / grid.w - (id.x / WALL.x * 0.78 + id.y / WALL.y * 0.22) * 0.62) / 0.42, 0.0, 1.0);
    c *= max(0.0, cos(a * a * a * (a * (6.0 * a - 15.0) + 10.0) * 3.14159265));
  }
  return c;
}

void main() {
  vec2 at = qt_TexCoord0 * vec2(1.0, 2.0), id = fract(at) * WALL; float n = at.y < 1.0 ? n0 : n1, all = 0.0; vec3 sum = vec3(0.0);
  if (far > 0.5) {
    id = floor(id / 4.0) * 4.0 + 1.5;
    for (int y = -14; y <= 14; y++) for (int x = -14; x <= 14; x++) { float k = exp(-float(x * x + y * y) / 76.0); all += k; sum += gives(floor(id + vec2(float(x), float(y)) + 0.5), n) * k; }
    fragColor = vec4(sqrt(sum / all), 1.0); return;
  }
  id = floor(id);
  for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) {
    float d2 = float(x * x + y * y), k = max(0.0, 1.0 - d2 * d2 / 625.0); k = k * k / (1.0 + d2 / 1.5); all += k;
    if (k > 0.0) sum += gives(id + vec2(float(x), float(y)), n) * k;
  }
  // it rises as it lights up, a little behind the light
  float rise = 0.0, part = 0.392, parts = 0.0;
  for (int i = 0; i < 6; i++) { vec3 c = light(id, max(n - float(i), 0.0)); rise += part * min(1.0, pow(max(c.r, max(c.g, c.b)), 2.2) * 1.3); parts += part; part *= 0.608; }
  fragColor = vec4(sqrt(sum / all), rise / parts);
}
