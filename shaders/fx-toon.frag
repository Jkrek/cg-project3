// fx-toon.frag — TOON / CEL SHADING.
// The smooth light brightness is rounded into a few flat steps (floor), then a
// rim light is added where the surface turns away from the camera.
uniform float uToonBands;
uniform float uToonRim;
uniform vec3  uToonRimColor;

void main() {
  vec3 P = vWorldPosition;
  vec3 V = normalize(uCameraPos - P);
  vec3 N = surfaceNormal(V);
  vec3 lit = shadeAll(baseColor(), N, P);

  float l = luminance(lit);
  float stepped = floor(l * uToonBands + 0.5) / uToonBands;
  vec3 color = lit * (stepped / max(l, 0.001));

  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  color += uToonRimColor * rim * uToonRim;
  fragColor = vec4(color, 1.0);
}
