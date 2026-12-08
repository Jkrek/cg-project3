// fx-colorkey.frag — BLACK BECOMES COLOR.
// Light the surface normally, then look at how bright each fragment came out.
// Fragments that are (nearly) black, like the unlit side of the model, are replaced
// by a color of the user's choice, which can slowly cycle through the hues.
uniform vec3  uKeyColor;
uniform float uKeyThreshold;  // brightness below which a fragment counts as "black"
uniform float uKeySoft;       // width of the soft edge
uniform float uKeyCycle;      // 0 = fixed color, more = hue cycles faster

void main() {
  vec3 P = vWorldPosition;
  vec3 V = normalize(uCameraPos - P);
  vec3 N = surfaceNormal(V);
  vec3 lit = shadeAll(baseColor(), N, P);

  float darkness = 1.0 - smoothstep(uKeyThreshold, uKeyThreshold + uKeySoft, luminance(lit));
  vec3 cycling = hsv2rgb(vec3(fract(uTime * uKeyCycle * 0.15 + vWorldPosition.y * 0.25), 0.9, 1.0));
  vec3 key = mix(uKeyColor, cycling, clamp(uKeyCycle, 0.0, 1.0));
  fragColor = vec4(mix(lit, key * (0.65 + 0.35 * sin(uTime * 3.0 + vWorldPosition.x * 4.0)), darkness), 1.0);
}
