#version 300 es
// basic.vert — shared vertex shader for EVERY fragment shader in this project.
// It transforms each vertex and hands the fragment shader the extra per-vertex
// data that the Level 3 effects need (barycentric coordinates, vertex ids, a group flag).

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aTexCoord;
layout(location = 3) in vec3 aBary;   // (1,0,0), (0,1,0) or (0,0,1): which corner of its triangle this vertex is
layout(location = 4) in vec3 aIds;    // index numbers of the triangle's 3 corner vertices (same on all 3 vertices)
layout(location = 5) in float aGroup; // per-vertex flag, 0 or 1 (used by the split-light effect)

uniform mat4 uModel;         // object space -> world space
uniform mat4 uView;          // world space  -> camera (view) space
uniform mat4 uProjection;    // view space   -> clip space
uniform mat3 uNormalMatrix;  // inverse transpose of uModel, for normals

out vec2 vTexCoord;
out vec3 vWorldNormal;
out vec3 vWorldPosition;
out vec3 vBary;          // interpolated: the fragment's own barycentric weights (λ0, λ1, λ2)
out float vGroup;        // interpolated flag: smooth where a triangle straddles two groups
flat out vec3 vIds;      // NOT interpolated: all three corner ids of the triangle

void main() {
  vec4 worldPosition = uModel * vec4(aPosition, 1.0);

  vTexCoord = aTexCoord;
  vWorldNormal = uNormalMatrix * aNormal;
  vWorldPosition = worldPosition.xyz;
  vBary = aBary;
  vGroup = aGroup;
  vIds = aIds;

  gl_Position = uProjection * uView * worldPosition;
}
