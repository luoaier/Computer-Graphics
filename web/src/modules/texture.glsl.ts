/**
 * 紋理取樣。METHOD 0 到 2 不使用硬體過濾，全部用 texelFetch 自己讀 texel 再混合；
 * METHOD 3 是 HW3 的 texture()，由 GPU 的取樣器處理。
 */
export const texVert = /* glsl */ `
uniform mat4 worldMatrix, MVP;
out vec2 vTexcoord;
out vec3 vNormalWorld;
void main() {
  gl_Position = MVP * vec4(position, 1.0);
  vNormalWorld = mat3(worldMatrix) * normal;
  vTexcoord = uv;
}`;

export const texFrag = /* glsl */ `
uniform sampler2D mapKd;
uniform vec2 uRepeat;
uniform int uWrap;        // 0 repeat, 1 clamp, 2 mirror
uniform float uLodBias;
uniform bool uShowMip;
uniform bool uShade;
uniform float uK[6];
in vec2 vTexcoord;
in vec3 vNormalWorld;
out vec4 FragColor;

// 把任意整數 texel 座標依環繞模式折回 [0, n)
int wrap1(int i, int n) {
  if (uWrap == 1) return clamp(i, 0, n - 1);
  if (uWrap == 2) { int m = ((i % (2 * n)) + 2 * n) % (2 * n); return m < n ? m : 2 * n - 1 - m; }
  return ((i % n) + n) % n;
}
vec3 texel(ivec2 p, int lod) {
  ivec2 s = textureSize(mapKd, lod);
  return texelFetch(mapKd, ivec2(wrap1(p.x, s.x), wrap1(p.y, s.y)), lod).rgb;
}
vec3 nearestTex(vec2 uv, int lod) {
  return texel(ivec2(floor(uv * vec2(textureSize(mapKd, lod)))), lod);
}
// 四個相鄰 texel 依距離加權
vec3 bilinearTex(vec2 uv, int lod) {
  vec2 st = uv * vec2(textureSize(mapKd, lod)) - 0.5;
  ivec2 i = ivec2(floor(st));
  vec2 f = fract(st);
  vec3 a = mix(texel(i, lod), texel(i + ivec2(1, 0), lod), f.x);
  vec3 b = mix(texel(i + ivec2(0, 1), lod), texel(i + ivec2(1, 1), lod), f.x);
  return mix(a, b, f.y);
}
// 一個像素在 texel 空間涵蓋多大，決定要用哪一層 mipmap
float mipLevel(vec2 uv) {
  vec2 s = vec2(textureSize(mapKd, 0));
  vec2 dx = dFdx(uv) * s, dy = dFdy(uv) * s;
  float lod = 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-8)) + uLodBias;
  float maxLod = floor(log2(max(s.x, s.y)));
  return clamp(lod, 0.0, maxLod);
}
vec3 trilinearTex(vec2 uv, float lod) {
  int l = int(floor(lod));
  int last = int(floor(log2(float(max(textureSize(mapKd, 0).x, textureSize(mapKd, 0).y)))));
  return mix(bilinearTex(uv, l), bilinearTex(uv, min(l + 1, last)), fract(lod));
}
vec3 sampleMap(vec2 uv, float lod) {
#if METHOD == 0
  return nearestTex(uv, 0);
#elif METHOD == 1
  return bilinearTex(uv, 0);
#elif METHOD == 2
  return trilinearTex(uv, lod);
#else
  return texture(mapKd, uv, uLodBias).rgb;
#endif
}
vec3 lodColor(float lod) {
  vec3 c[6] = vec3[6](vec3(0.92,0.92,0.92), vec3(0.95,0.62,0.22), vec3(0.62,0.80,0.28), vec3(0.25,0.72,0.70), vec3(0.32,0.52,0.92), vec3(0.62,0.36,0.80));
  float x = clamp(lod, 0.0, 4.999);
  return mix(c[int(x)], c[int(x) + 1], fract(x));
}

void main() {
  vec2 uv = vTexcoord * uRepeat;
  float lod = mipLevel(uv);
  vec2 wrapped = uWrap == 1 ? clamp(uv, 0.0, 1.0) : uWrap == 2 ? 1.0 - abs(mod(uv, 2.0) - 1.0) : fract(uv);

  vec3 result = sampleMap(uv, lod);
  if (uK[5] < 1.0) {
    // 逐步動畫：依序混入每個階段的中間結果
    vec3 c = vec3(0.16);
    c = mix(c, vec3(vTexcoord, 0.0), uK[0]);
    c = mix(c, vec3(wrapped, 0.0), uK[1]);
    c = mix(c, nearestTex(uv, 0), uK[2]);
#if METHOD >= 1
    c = mix(c, bilinearTex(uv, 0), uK[3]);
#endif
#if METHOD >= 2
    c = mix(c, lodColor(lod) * (0.45 + 0.55 * result), uK[4]);
#endif
    result = mix(c, result, uK[5]);
  }
  if (uShowMip) result = lodColor(lod) * (0.45 + 0.55 * result);
  if (uShade) {
    vec3 N = normalize(gl_FrontFacing ? vNormalWorld : -vNormalWorld);
    float d = 0.45 + 0.6 * max(dot(N, normalize(vec3(0.3, 0.9, 0.5))), 0.0);
    result *= mix(1.0, d, uK[5]);
  }
  FragColor = vec4(result, 1.0);
}`;
