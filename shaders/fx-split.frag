// fx-split.frag — SPLIT LIGHTS using a per-vertex attribute.
// Each vertex carries a flag (aGroup = 0 or 1, chosen in main.js by height, by angle
// or by vertex index). Group 0 is lit only by light A, group 1 only by light B,
// each with its own color and direction. Where a triangle has corners from both
// groups, the interpolated flag blends the two lights.
uniform vec3  uSplitColorA;
uniform vec3  uSplitColorB;
uniform vec3  uSplitDirA;   // toward light A
uniform vec3  uSplitDirB;   // toward light B
uniform float uSplitSoft;   // 0 = hard edge between groups, 1 = very soft

void main() {
  vec3 P = vWorldPosition;
  vec3 V = normalize(uCameraPos - P);
  vec3 N = surfaceNormal(V);
  vec3 base = baseColor();

  float g = smoothstep(0.5 - 0.5 * uSplitSoft - 0.001, 0.5 + 0.5 * uSplitSoft + 0.001, vGroup);
  vec3 a = lightContribution(N, V, normalize(uSplitDirA), uSplitColorA, base);
  vec3 b = lightContribution(N, V, normalize(uSplitDirB), uSplitColorB, base);
  fragColor = vec4(uAmbient * base + mix(a, b, g), 1.0);
}
