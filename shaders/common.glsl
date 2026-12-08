// common.glsl — pasted in front of EVERY fragment shader by main.js (after the #version line).
// It holds the inputs, the texture lookup, and the Blinn/Phong light + material model,
// so each effect file only has to say what is different about it.

in vec2 vTexCoord;
in vec3 vWorldNormal;
in vec3 vWorldPosition;
in vec3 vBary;
in float vGroup;
flat in vec3 vIds;

out vec4 fragColor;

// ---- scene ----
uniform float uTime;        // seconds
uniform vec3  uCameraPos;   // world-space eye position, for the specular term

// ---- textures: two textures that can be blended ----
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uTexBlend;    // 0 = only A, 1 = only B
uniform float uTexScale;    // repeats the texture coordinates
uniform vec3  uTint;        // multiplies the texture color

// ---- lights (colors already multiplied by intensity; black = off) ----
uniform vec3  uAmbient;
uniform vec3  uDirDir;      // unit vector pointing TOWARD the directional light
uniform vec3  uDirColor;
#define NPOINT 3
uniform vec3  uPointPos[NPOINT];
uniform vec3  uPointColor[NPOINT];
uniform float uFalloff;     // distance attenuation: 1 / (1 + uFalloff * d^2)
uniform vec3  uSpotPos;
uniform vec3  uSpotDir;     // unit vector the spotlight points along
uniform vec3  uSpotColor;
uniform float uSpotCos;     // cosine of the cone's half angle
uniform float uSpotSoft;    // width of the soft edge, in cosine units

// ---- material ----
uniform float uKd;          // diffuse strength
uniform float uKs;          // specular strength
uniform float uShininess;   // specular exponent
uniform vec3  uSpecColor;
uniform bool  uBlinn;       // true = Blinn (half vector), false = Phong (reflection vector)

// ------------------------------------------------------------------
// small helpers
// ------------------------------------------------------------------
float luminance(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}

float hash11(float x) { return fract(sin(x * 12.9898) * 43758.5453); }

// ------------------------------------------------------------------
// base color: texture A blended with texture B
// ------------------------------------------------------------------
vec3 baseColor() {
  vec2 uv = vTexCoord * uTexScale;
  vec3 a = texture(uTexA, uv).rgb;
  vec3 b = texture(uTexB, uv).rgb;
  return mix(a, b, uTexBlend) * uTint;
}

// Interpolated normals are not unit length. The teapot also has open edges, so
// we flip the normal when we see the back side of a surface (two-sided lighting).
vec3 surfaceNormal(vec3 V) {
  vec3 N = normalize(vWorldNormal);
  if (dot(N, V) < 0.0) N = -N;
  return N;
}

// ------------------------------------------------------------------
// one light, diffuse + specular. L points from the surface TOWARD the light.
// ------------------------------------------------------------------
vec3 lightContribution(vec3 N, vec3 V, vec3 L, vec3 lightColor, vec3 base) {
  float nDotL = max(dot(N, L), 0.0);
  vec3 diffuse = uKd * base * lightColor * nDotL;

  float spec = 0.0;
  if (nDotL > 0.0) {
    if (uBlinn) {
      vec3 H = normalize(L + V);                       // halfway between light and eye
      spec = pow(max(dot(N, H), 0.0), uShininess);
    } else {
      vec3 R = reflect(-L, N);                          // mirror direction of the light
      // Phong needs about 1/4 of the Blinn exponent to give a similar highlight size.
      spec = pow(max(dot(R, V), 0.0), uShininess * 0.25);
    }
  }
  vec3 specular = uKs * uSpecColor * lightColor * spec;
  return diffuse + specular;
}

// All the Level 1/2 lights added together: ambient + directional + 3 point + 1 spot.
vec3 shadeAll(vec3 base, vec3 N, vec3 P) {
  vec3 V = normalize(uCameraPos - P);
  vec3 color = uAmbient * base;                         // ambient term

  color += lightContribution(N, V, normalize(uDirDir), uDirColor, base);

  for (int i = 0; i < NPOINT; i++) {
    vec3 toLight = uPointPos[i] - P;
    float d = length(toLight);
    float atten = 1.0 / (1.0 + uFalloff * d * d);
    color += atten * lightContribution(N, V, toLight / d, uPointColor[i], base);
  }

  vec3 toSpot = uSpotPos - P;
  float dSpot = length(toSpot);
  vec3 Ls = toSpot / dSpot;
  float cone = smoothstep(uSpotCos, uSpotCos + uSpotSoft, dot(-Ls, normalize(uSpotDir)));
  float attenSpot = 1.0 / (1.0 + uFalloff * dSpot * dSpot);
  color += cone * attenSpot * lightContribution(N, V, Ls, uSpotColor, base);

  return color;
}
