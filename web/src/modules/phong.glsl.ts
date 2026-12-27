/**
 * HW3 phong_shading_demo.vs / .fs 的 WebGL 2 版本。
 * 光照算式照作業寫法，差別只有：
 *   1. 拆成 lighting()，讓 Gouraud 可以在頂點著色器呼叫同一段程式。
 *   2. 用 #define 切換高光算法，每個版本編譯成獨立的 shader，計時才有意義。
 *   3. 每一項乘上 uTerm[i]，供逐步動畫逐項加入。
 */
const lighting = /* glsl */ `
uniform vec3 Ka, Ks;
uniform float Ns;
uniform vec3 eyePos;
uniform vec3 ambientLight;
uniform vec3 dirLightDir, dirLightRadiance;
uniform vec3 pointLightPos, pointLightIntensity;
uniform vec3 spotLightPos, spotLightDir, spotLightIntensity;
uniform float spotLightCosFalloff, spotLightCosTotal;
uniform float uTerm[5];

// Phong：反射向量 R 與視線 V 的夾角
float specPhong(vec3 N, vec3 L, vec3 V) { return pow(max(dot(reflect(-L, N), V), 0.0), Ns); }
// Blinn-Phong：半向量 H 與法向量 N 的夾角
float specBlinn(vec3 N, vec3 L, vec3 V) { return pow(max(dot(N, normalize(L + V)), 0.0), Ns); }

#if SPECULAR == 0        // 作業原版：平行光用 Blinn-Phong，點光源與聚光燈用 Phong
  #define SPEC_DIR specBlinn
  #define SPEC_LOCAL specPhong
#elif SPECULAR == 1      // 全部用 Phong
  #define SPEC_DIR specPhong
  #define SPEC_LOCAL specPhong
#else                    // 全部用 Blinn-Phong
  #define SPEC_DIR specBlinn
  #define SPEC_LOCAL specBlinn
#endif

vec3 lighting(vec3 P, vec3 N, vec3 Kd) {
  vec3 V = normalize(eyePos - P);

  // 環境光
  vec3 color = uTerm[0] * Ka * ambientLight;

  // 平行光
  vec3 Ld = normalize(-dirLightDir);
  color += dirLightRadiance * (uTerm[1] * Kd * max(dot(N, Ld), 0.0) + uTerm[2] * Ks * SPEC_DIR(N, Ld, V));

  // 點光源：強度隨距離平方衰減
  vec3 toP = pointLightPos - P;
  float dp = length(toP);
  vec3 Lp = toP / dp;
  color += uTerm[3] / (dp * dp) * pointLightIntensity
         * (Kd * max(dot(N, Lp), 0.0) + Ks * SPEC_LOCAL(N, Lp, V));

  // 聚光燈：內外錐之間平滑過渡，再取 6 次方讓光斑集中
  vec3 toS = spotLightPos - P;
  float ds = length(toS);
  vec3 Ls = toS / ds;
  float theta = dot(-Ls, normalize(spotLightDir));
  float spot = clamp((theta - spotLightCosTotal) / (spotLightCosFalloff - spotLightCosTotal), 0.0, 1.0);
  spot = pow(spot, 6.0);
  color += uTerm[4] * spot / (ds * ds) * spotLightIntensity
         * (Kd * max(dot(N, Ls), 0.0) + Ks * SPEC_LOCAL(N, Ls, V));
  return color;
}`;

export const phongVert = /* glsl */ `
uniform mat4 worldMatrix, normalMatrixW, MVP;
in vec3 kd;
out vec3 vPosWorld;
out vec3 vNormalWorld;
out vec3 vKd;
#ifdef MAP_KD
uniform sampler2D mapKd;
out vec2 vTexcoord;
#endif
#ifdef GOURAUD
out vec3 vColor;
${lighting}
#endif
void main() {
  gl_Position = MVP * vec4(position, 1.0);
  vPosWorld = (worldMatrix * vec4(position, 1.0)).xyz;
  vNormalWorld = normalize((normalMatrixW * vec4(normal, 0.0)).xyz);
  vKd = kd;
#ifdef MAP_KD
  vTexcoord = uv;
  #ifdef GOURAUD
  vKd = texture(mapKd, uv).rgb;
  #endif
#endif
#ifdef GOURAUD
  vColor = lighting(vPosWorld, vNormalWorld, vKd);   // 只在頂點算光照，三角形內部用內插
#endif
}`;

export const phongFrag = /* glsl */ `
in vec3 vPosWorld;
in vec3 vNormalWorld;
in vec3 vKd;
#ifdef MAP_KD
uniform sampler2D mapKd;
in vec2 vTexcoord;
#endif
#ifdef GOURAUD
in vec3 vColor;
#else
${lighting}
#endif
out vec4 FragColor;
void main() {
#ifdef GOURAUD
  FragColor = vec4(vColor, 1.0);
#else
  #ifdef FLAT
  vec3 N = normalize(cross(dFdx(vPosWorld), dFdy(vPosWorld)));   // 三角形的面法向量
  #else
  vec3 N = normalize(vNormalWorld);
  #endif
  #ifdef MAP_KD
  vec3 effectiveKd = texture(mapKd, vTexcoord).rgb;   // 有貼圖就取代 Kd
  #else
  vec3 effectiveKd = vKd;
  #endif
  FragColor = vec4(lighting(vPosWorld, N, effectiveKd), 1.0);
#endif
}`;
