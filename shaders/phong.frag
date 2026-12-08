// phong.frag — Levels 1 and 2: texture + Blinn/Phong lighting.
void main() {
  vec3 P = vWorldPosition;
  vec3 V = normalize(uCameraPos - P);
  vec3 N = surfaceNormal(V);
  fragColor = vec4(shadeAll(baseColor(), N, P), 1.0);
}
