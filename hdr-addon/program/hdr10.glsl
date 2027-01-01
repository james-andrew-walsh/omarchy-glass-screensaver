#version 440

// What puts the glass on the window, and stretches it if it was drawn with fewer pixels. The glass is linear light
// in which 1.0 is 80 nits. This turns it into HDR10, which takes half the memory of a window of linear light:
// BT.2020 colors on the PQ curve, 10 bits each. It has to come after the stretching: halfway between a bright tile
// and a dark one would otherwise be far too dark.
layout(location = 0) in vec2 qt_TexCoord0; layout(location = 0) out vec4 fragColor;
layout(std140, binding = 0) uniform buf { mat4 qt_Matrix; float qt_Opacity; };
layout(binding = 1) uniform sampler2D source;
void main() {
  vec3 c = mat3(0.627404, 0.069097, 0.016391, 0.329283, 0.919540, 0.088013, 0.043313, 0.011362, 0.895595) * max(texture(source, qt_TexCoord0).rgb, vec3(0.0));
  c = pow(min(c * 0.008, vec3(1.0)), vec3(0.1593017578125)); // 0.008 is 80 of PQ's 10000 nits
  c = pow((0.8359375 + 18.8515625 * c) / (1.0 + 18.6875 * c), vec3(78.84375));
  // less than one step of the 10 bits, so that dark, slow slopes don't show bands
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  fragColor = vec4(c + grain / 1023.0, 1.0);
}
