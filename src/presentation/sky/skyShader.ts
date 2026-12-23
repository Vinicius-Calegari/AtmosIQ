export const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

/**
 * One full-screen pass: sky gradient, sun, moon, stars, clouds, four misty
 * ridges and the rain or snow of the hour. Coordinates have y pointing up;
 * lengths are fractions of the scene height.
 */
export const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uTime, uDrift, uBase, uCloud, uRain, uSnow, uFog, uWind, uElev, uSeed, uFlash, uPhase, uScroll;
uniform vec3 uZenith, uHorizon, uRidge;
uniform vec2 uSun, uMoon;
uniform vec4 uCalm;  // centre and half size of the headline, where clouds thin out
uniform vec4 uLabel; // same, for the temperature that rides the hill
uniform float uTop;  // where the top bar starts

float fall(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }
// 1 inside a box, fading to 0 over the soft distance (all in fractions of the scene height)
float around(vec2 uv, vec4 box, float aspect, float soft) {
  vec2 d = max(abs(uv - box.xy) - box.zw, 0.0) * vec2(aspect, 1.0);
  return fall(0.0, soft, length(d));
}
float luma(vec3 c) { return dot(pow(c, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
  return s;
}
float ridgeLine(float x, float seed) {
  float s = 0.0, a = 0.55, f = 1.0;
  for (int i = 0; i < 5; i++) {
    float n = noise(vec2(x * f + seed, seed * 1.7 + float(i) * 9.1));
    s += a * n; f *= 2.07; a *= 0.44;
  }
  return s;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float day = smoothstep(-0.12, 0.25, uElev);
  float low = exp(-pow((uElev - 0.03) / 0.17, 2.0)); // sunrise and sunset

  // The bright band stays under the headline and climbs towards the sides,
  // so the words always sit on the deep part of the sky.
  float side = smoothstep(0.0, 1.0, (abs(uv.x - uCalm.x) - uCalm.z * 0.8) / max(0.5 - uCalm.z * 0.8, 0.05));
  side *= smoothstep(0.85, 1.2, aspect); // no room at the sides of a phone
  float size = mix(0.027, 0.046, smoothstep(0.85, 1.2, aspect));
  float lowTop = clamp(uCalm.y - uCalm.w, uBase + 0.07, uBase + 0.4);
  float t = smoothstep(uBase - 0.03, mix(lowTop, max(lowTop, uBase + 0.42), side), uv.y);
  vec3 col = mix(uHorizon, uZenith, pow(t, 0.62));

  // Stars
  float night = 1.0 - smoothstep(-0.28, -0.06, uElev);
  if (night > 0.01) {
    vec2 g = p * 95.0, id = floor(g);
    float r = hash(id + 3.1);
    vec2 o = vec2(hash(id + 1.7), hash(id + 8.3)) * 0.6 + 0.2;
    float d = length(fract(g) - o);
    float dot0 = mix(0.03, 0.11, pow(hash(id + 5.5), 6.0));
    float star = step(0.93, r) * fall(dot0 * 0.4, dot0 + 0.07, d);
    star *= 0.65 + 0.35 * sin(uTime * (0.7 + r * 2.0) + r * 60.0);
    col += star * night * smoothstep(uBase, uBase + 0.3, uv.y) * 0.85;
  }

  // Clouds: flattened towards the horizon, thinner behind the headline
  float persp = 1.0 / (0.32 + max(0.0, uv.y - uBase) * 1.15);
  vec2 q = vec2((p.x - aspect * 0.5) * persp * 0.95 + uDrift, persp * 2.3 + uSeed);
  vec2 warp = vec2(fbm(q + 1.7), fbm(q + vec2(5.2, 1.3)));
  float n = fbm(q + warp * 0.95 + uTime * 0.006);
  float edge = mix(0.74, 0.2, uCloud);
  float a = smoothstep(edge, edge + 0.26, n) * smoothstep(0.02, 0.16, uCloud);
  float up = fbm(q + warp * 0.95 + vec2(0.1, -0.16));
  float light = clamp(0.5 + (n - up) * 2.6, 0.0, 1.0);
  vec3 cloudLit = mix(mix(uHorizon, vec3(0.32, 0.38, 0.5), 0.35), mix(vec3(0.97, 0.98, 1.0), vec3(1.0, 0.74, 0.58), low * 0.8), max(day, low * 0.7));
  vec3 cloudDark = mix(uZenith, uHorizon, 0.42) * mix(0.9, 0.86, uCloud);
  vec3 cloudCol = mix(cloudDark, cloudLit, light * mix(1.0, 0.34, smoothstep(0.55, 1.0, uCloud)));
  float calm = around(uv, uCalm, aspect, 0.3);
  col = mix(col, cloudCol, a * (0.92 - 0.6 * calm));
  // White text needs 4.5:1. Behind it, whatever is too bright moves towards the
  // deep colour of the upper sky, just enough to stay under a brightness cap.
  float behind = max(around(uv, uCalm, aspect, 0.42), around(uv, uLabel, aspect, 0.1));
  behind = max(behind, smoothstep(uTop - 0.2, uTop + 0.01, uv.y));
  float lum = luma(col), deep = min(luma(uZenith), 0.13);
  col = mix(col, uZenith, clamp((lum - 0.13) / max(lum - deep, 0.001), 0.0, 1.0) * behind);
  col += vec3(0.75, 0.8, 1.0) * uFlash * (0.25 + 0.6 * a) * smoothstep(uBase, 1.0, uv.y);

  // Sun
  vec2 toSun = p - vec2(uSun.x * aspect, uSun.y);
  float ds = length(toSun);
  float sunUp = smoothstep(-0.14, 0.02, uElev);
  vec3 sunCol = mix(vec3(1.0, 0.62, 0.36), vec3(1.0, 0.95, 0.84), smoothstep(0.02, 0.4, uElev));
  float veil = (1.0 - 0.8 * smoothstep(0.45, 1.0, uCloud)) * (1.0 - 0.55 * a);
  float open = fall(0.6, 0.92, uCloud) * (1.0 - 0.7 * a);
  col = mix(col, sunCol, clamp(exp(-ds * 5.5) * 0.55 + exp(-ds * 2.2) * 0.22 * low, 0.0, 1.0) * sunUp * veil * (1.0 - 0.85 * behind));
  col = mix(col, vec3(1.0, 0.985, 0.95), fall(size - 0.0012, size + 0.0012, ds) * sunUp * open);

  // Moon, with today's phase
  vec2 m = (p - vec2(uMoon.x * aspect, uMoon.y)) / (size * 0.8);
  float dm = length(m);
  if (dm < 6.0 && night > 0.01) {
    float z = sqrt(max(0.0, 1.0 - dm * dm));
    float ang = uPhase * 6.28318;
    float lit = smoothstep(-0.08, 0.16, dot(vec3(m, z), vec3(sin(ang), 0.0, -cos(ang))));
    float maria = 0.86 + 0.2 * fbm(m * 2.2 + 4.0);
    float disc = fall(0.94, 1.0, dm);
    col += vec3(0.55, 0.65, 0.85) * exp(-dm * 0.9) * 0.22 * night * veil;
    col = mix(col, mix(uZenith * 1.25, vec3(0.96, 0.95, 0.9) * maria, lit), disc * night * open);
  }

  // Ridges, far to near. Fog lowers the contrast between them.
  vec3 haze = mix(uHorizon, uZenith, 0.12 + 0.42 * low);
  for (int i = 0; i < 4; i++) {
    float k = float(i) / 3.0;
    float x = p.x * mix(1.05, 1.75, k) + uSeed * (3.1 + k * 5.0);
    float h = uBase + mix(0.02, -0.17, k) + (ridgeLine(x, uSeed + float(i) * 4.7) - 0.45) * mix(0.12, 0.2, k) + uScroll * mix(0.02, 0.09, k);
    float inside = smoothstep(-0.0012, 0.0012, h - uv.y);
    float depth = mix(0.66, 1.0, pow(k, 0.85)) * mix(1.0, 0.86 + 0.1 * k, uFog);
    vec3 body = mix(haze, uRidge, depth);
    float mist = smoothstep(0.0, 0.2, h - uv.y) * mix(0.16, 0.03, k) * (0.75 + 0.5 * uFog);
    col = mix(col, mix(body, haze, mist), inside);
  }

  // Rain
  if (uRain > 0.01) {
    float drops = 0.0;
    for (int i = 0; i < 3; i++) {
      float s = 1.0 + float(i) * 0.7;
      vec2 r = vec2(p.x + p.y * uWind * 0.028, p.y) * vec2(58.0, 3.4) * s;
      float column = floor(r.x);
      r.y += uTime * (5.6 + hash(vec2(column, s)) * 2.4) + hash(vec2(column, s + 4.0)) * 20.0;
      float on = step(1.0 - 0.55 * uRain, hash(vec2(column, floor(r.y)) + s * 13.0));
      vec2 f = fract(r);
      drops += on * fall(0.02, 0.13, abs(f.x - 0.5)) * smoothstep(0.0, 0.25, f.y) * fall(0.3, 0.62, f.y) / s;
    }
    col = mix(col, mix(uHorizon, vec3(1.0), 0.45), clamp(drops * 0.34, 0.0, 0.5) * (1.0 - 0.55 * calm));
  }

  // Snow
  if (uSnow > 0.01) {
    float flakes = 0.0;
    for (int i = 0; i < 3; i++) {
      float s = 9.0 + float(i) * 7.0;
      vec2 r = vec2(p.x - uTime * uWind * 0.006, p.y + uTime * (0.09 - float(i) * 0.02)) * s;
      r.x += sin(uTime * 0.6 + floor(r.y) * 2.0) * 0.18;
      vec2 id = floor(r);
      vec2 o = vec2(hash(id + s), hash(id + s + 5.0)) * 0.6 + 0.2;
      flakes += step(1.0 - 0.6 * uSnow, hash(id + s * 2.0)) * fall(0.03, 0.1, length(fract(r) - o));
    }
    col = mix(col, vec3(1.0), clamp(flakes * 0.8, 0.0, 0.85));
  }

  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 160.0; // hides banding
  gl_FragColor = vec4(col, 1.0);
}
`;
