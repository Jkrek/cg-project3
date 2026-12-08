// fx-nearest.frag — NEAREST-VERTEX MOSAIC.
// Every vertex gets its own color from its index number (a hash turned into a hue).
// A fragment takes the color of the corner with the biggest barycentric weight,
// so each triangle splits into 3 flat patches and the mesh turns into a stained-glass mosaic.
uniform float uNearHue;    // rotates every color around the hue wheel
uniform float uNearSat;
uniform float uNearMix;    // 0 = pure vertex colors, 1 = the texture instead
uniform float uNearLight;  // 0 = flat color, 1 = fully lit

void main() {
  vec3 P = vWorldPosition;
  vec3 V = normalize(uCameraPos - P);
  vec3 N = surfaceNormal(V);

  float id = vIds.z;
  if (vBary.x >= vBary.y && vBary.x >= vBary.z) id = vIds.x;
  else if (vBary.y >= vBary.z) id = vIds.y;

  vec3 vertexColor = hsv2rgb(vec3(fract(hash11(id) + uNearHue), uNearSat, 1.0));
  vec3 base = mix(vertexColor, baseColor(), uNearMix);
  vec3 lit = shadeAll(base, N, P);
  fragColor = vec4(mix(base * 0.85, lit, uNearLight), 1.0);
}
