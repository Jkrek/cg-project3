// fx-bary.frag — BARYCENTRIC ZONES.
// Inside each triangle the weights (λ0, λ1, λ2) say where the fragment is:
//   smallest weight near 0    -> close to an edge
//   all weights near 1/3      -> the middle of the triangle
//   largest weight near 1     -> close to a corner
// Each of those ranges gets its own color.
uniform vec3  uZoneEdgeColor;
uniform vec3  uZoneCenterColor;
uniform vec3  uZoneCornerColor;
uniform float uZoneEdge;      // edge zone: smallest weight below this
uniform float uZoneCenter;    // center zone: smallest weight above this
uniform float uZoneCorner;    // corner zone: largest weight above this
uniform float uZoneStrength;  // how strongly the zone colors replace the texture

void main() {
  vec3 P = vWorldPosition;
  vec3 V = normalize(uCameraPos - P);
  vec3 N = surfaceNormal(V);
  vec3 lit = shadeAll(baseColor(), N, P);
  float shade = clamp(luminance(lit) * 1.6, 0.6, 1.2);

  float smallest = min(vBary.x, min(vBary.y, vBary.z));
  float largest  = max(vBary.x, max(vBary.y, vBary.z));

  vec3 color = lit;
  color = mix(color, uZoneEdgeColor   * shade, step(smallest, uZoneEdge)   * uZoneStrength);
  color = mix(color, uZoneCenterColor * shade, step(uZoneCenter, smallest) * uZoneStrength);
  color = mix(color, uZoneCornerColor * shade, step(uZoneCorner, largest)  * uZoneStrength);
  fragColor = vec4(color, 1.0);
}
