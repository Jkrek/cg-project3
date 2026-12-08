// fx-wire.frag — NEON WIREFRAME.
// On an edge of a triangle the weight of the opposite corner is 0, so the SMALLEST
// barycentric weight tells how close this fragment is to the nearest edge.
// fwidth() says how fast that weight changes per pixel, so the line stays
// a constant number of pixels wide no matter how big the triangle is on screen.
uniform vec3  uWireColor;
uniform float uWireWidth;  // edge width in pixels
uniform float uWireGlow;   // soft halo around the edge
uniform float uWireFill;   // 0 = black surface, 1 = fully lit textured surface
uniform float uWirePulse;  // speed of the brightness wave travelling up the model

void main() {
  vec3 P = vWorldPosition;
  vec3 V = normalize(uCameraPos - P);
  vec3 N = surfaceNormal(V);
  vec3 lit = shadeAll(baseColor(), N, P);
  vec3 fill = mix(vec3(0.015), lit, uWireFill);

  vec3 w = fwidth(vBary);                                   // change per pixel
  vec3 s = smoothstep(vec3(0.0), w * uWireWidth, vBary);    // 0 on an edge, 1 inside
  float edge = 1.0 - min(s.x, min(s.y, s.z));

  float nearest = min(vBary.x, min(vBary.y, vBary.z));
  float scale = max(w.x, max(w.y, w.z)) * uWireWidth * 3.0 + 1e-5;
  float glow = exp(-nearest / scale) * uWireGlow;

  float pulse = 0.7 + 0.3 * sin(uTime * uWirePulse - vWorldPosition.y * 5.0);
  fragColor = vec4(fill + uWireColor * (edge + glow) * pulse, 1.0);
}
